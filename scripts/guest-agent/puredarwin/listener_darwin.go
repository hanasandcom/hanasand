package main

import (
	"crypto/tls"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"golang.org/x/sys/unix"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"time"
)

type vsock int
type addr string

func (a addr) Network() string { return "vsock" }
func (a addr) String() string  { return string(a) }
func (l vsock) Addr() net.Addr { return addr("guest:8443") }
func (l vsock) Close() error   { return unix.Close(int(l)) }

type stream struct{ *os.File }

func (s stream) LocalAddr() net.Addr  { return addr("guest:8443") }
func (s stream) RemoteAddr() net.Addr { return addr("host") }
func (l vsock) Accept() (net.Conn, error) {
	for {
		fd, peer, err := unix.Accept(int(l))
		if err == unix.EINTR {
			continue
		}
		if err != nil {
			return nil, err
		}
		unix.CloseOnExec(fd)
		remote, ok := peer.(*unix.SockaddrVM)
		if !ok || remote.CID != 2 {
			unix.Close(fd)
			continue
		}
		if err = unix.SetNonblock(fd, true); err != nil {
			unix.Close(fd)
			return nil, err
		}
		return stream{os.NewFile(uintptr(fd), "vsock")}, nil
	}
}

func main() {
	pair, err := tls.LoadX509KeyPair("agent.crt", "agent.key")
	if err != nil {
		log.Fatal(err)
	}
	data, err := os.ReadFile("server.crt")
	if err != nil {
		log.Fatal(err)
	}
	block, _ := pem.Decode(data)
	if block == nil {
		log.Fatal("invalid host certificate")
	}
	host, err := x509.ParseCertificate(block.Bytes)
	if err != nil {
		log.Fatal(err)
	}
	config := &tls.Config{Certificates: []tls.Certificate{pair}, MinVersion: tls.VersionTLS13, ClientAuth: tls.RequireAnyClientCert,
		VerifyConnection: func(cs tls.ConnectionState) error {
			now := time.Now()
			if len(cs.PeerCertificates) == 0 || !host.Equal(cs.PeerCertificates[0]) || now.Before(host.NotBefore) || now.After(host.NotAfter) {
				return errors.New("untrusted LXD host")
			}
			return nil
		}}
	fd, err := unix.Socket(unix.AF_VSOCK, unix.SOCK_STREAM, 0)
	if err != nil {
		log.Fatal(err)
	}
	unix.CloseOnExec(fd)
	if err = unix.Bind(fd, &unix.SockaddrVM{CID: 0xffffffff, Port: 8443}); err != nil {
		log.Fatal(err)
	}
	if err = unix.Listen(fd, 32); err != nil {
		log.Fatal(err)
	}
	server := http.Server{Handler: routes(), ReadHeaderTimeout: 10 * time.Second, IdleTimeout: time.Minute}
	go func() {
		for {
			value := strconv.FormatInt(time.Now().Unix(), 10)
			if err := exec.Command("/usr/sbin/sysctl", "-w", "machdep.lxd_heartbeat="+value).Run(); err != nil {
				log.Print(err)
			}
			time.Sleep(3 * time.Second)
		}
	}()
	log.Fatal(server.Serve(tls.NewListener(vsock(fd), config)))
}

// net/http interrupts the pending TLS read during a WebSocket upgrade.
// os.File wraps the temporary deadline in a PathError, which TLS otherwise
// remembers as a permanent error on all subsequent WebSocket reads.
func (s stream) Read(b []byte) (int, error) {
	n, err := s.File.Read(b)
	if errors.Is(err, os.ErrDeadlineExceeded) {
		return n, &net.OpError{Op: "read", Net: "vsock", Err: os.ErrDeadlineExceeded}
	}
	return n, err
}
