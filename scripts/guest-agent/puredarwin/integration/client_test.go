//go:build lxdtest

package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	lxd "github.com/canonical/lxd/client"
	"github.com/canonical/lxd/shared/api"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestClient(t *testing.T) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	template := &x509.Certificate{SerialNumber: big.NewInt(1), NotBefore: time.Now().Add(-time.Minute), NotAfter: time.Now().Add(time.Minute), ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth}}
	raw, err := x509.CreateCertificate(rand.Reader, template, template, pub, priv)
	if err != nil {
		t.Fatal(err)
	}
	cert, err := x509.ParseCertificate(raw)
	if err != nil {
		t.Fatal(err)
	}
	roots := x509.NewCertPool()
	roots.AddCert(cert)
	srv := httptest.NewUnstartedServer(routes())
	srv.TLS = &tls.Config{ClientAuth: tls.RequireAndVerifyClientCert, ClientCAs: roots}
	srv.StartTLS()
	defer srv.Close()
	client := srv.Client()
	tr := client.Transport.(*http.Transport)
	tr.TLSClientConfig.Certificates = []tls.Certificate{{Certificate: [][]byte{raw}, PrivateKey: priv}}
	tr.TLSClientConfig.ServerName = "127.0.0.1"
	tr.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, "tcp", srv.Listener.Addr().String())
	}
	agent, err := lxd.ConnectLXDHTTP(nil, client)
	if err != nil {
		t.Fatal(err)
	}
	defer agent.Disconnect()
	var out, errs bytes.Buffer
	done := make(chan bool)
	op, err := agent.ExecInstance("", api.InstanceExecPost{User: uint32(os.Getuid()), Group: uint32(os.Getgid()), Command: []string{"/bin/sh", "-c", "cat; printf error >&2; exit 7"}, WaitForWS: true}, &lxd.InstanceExecArgs{Stdin: strings.NewReader("test"), Stdout: &out, Stderr: &errs, DataDone: done})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	if err = op.WaitContext(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case <-done:
	case <-ctx.Done():
		t.Fatal(ctx.Err())
	}
	if out.String() != "test" || errs.String() != "error" || op.Get().Metadata["return"] != float64(7) {
		t.Fatal(out.String(), errs.String(), op.Get().Metadata)
	}
}
