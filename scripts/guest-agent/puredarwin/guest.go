package main

import (
	"context"
	"encoding/json"
	"github.com/pkg/sftp"
	"net"
	"net/http"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

func files(w http.ResponseWriter, r *http.Request) {
	if !strings.EqualFold(r.Header.Get("Upgrade"), "sftp") || !strings.EqualFold(r.Header.Get("Connection"), "Upgrade") {
		http.Error(w, "Expected SFTP upgrade", 400)
		return
	}
	conn, rw, err := http.NewResponseController(w).Hijack()
	if err != nil {
		return
	}
	defer conn.Close()
	rw.WriteString("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: sftp\r\n\r\n")
	if rw.Flush() != nil {
		return
	}
	server, err := sftp.NewServer(conn, sftp.WithServerWorkingDirectory("/"))
	if err != nil {
		return
	}
	defer server.Close()
	server.Serve()
}

type snapshot struct {
	Processes, Total, Page, Free, Active, Inactive, Block, Blocks, Avail, Unused, Hz uint64
	Type                                                                             string
	CPU                                                                              [][4]uint64
	Network                                                                          map[string][6]uint64
}

func guest(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()
	data, err := exec.CommandContext(ctx, "/usr/local/bin/pd-snapshot").Output()
	var s snapshot
	if err != nil || json.Unmarshal(data, &s) != nil || s.Hz == 0 || len(s.CPU) == 0 {
		http.Error(w, "Guest counters unavailable", 503)
		return
	}
	cpu, network, interfaces := object{}, object{}, object{}
	var busy uint64
	for i, c := range s.CPU {
		busy += c[0] + c[1] + c[3]
		row := object{}
		for j, k := range []string{"user", "system", "idle", "nice"} {
			row["cpu_seconds_"+k] = float64(c[j]) / float64(s.Hz)
		}
		cpu["cpu"+strconv.Itoa(i)] = row
	}
	devices, _ := net.Interfaces()
	for _, d := range devices {
		n := s.Network[d.Name]
		network[d.Name] = object{"network_receive_bytes": n[0], "network_transmit_bytes": n[1], "network_receive_packets": n[2], "network_transmit_packets": n[3], "network_receive_errs": n[4], "network_transmit_errs": n[5]}
		addresses := []object{}
		addrs, _ := d.Addrs()
		for _, a := range addrs {
			ip, ok := a.(*net.IPNet)
			if !ok {
				continue
			}
			bits, _ := ip.Mask.Size()
			family, scope := "inet6", "global"
			if ip.IP.To4() != nil {
				family = "inet"
			}
			if ip.IP.IsLoopback() {
				scope = "local"
			} else if ip.IP.IsLinkLocalUnicast() {
				scope = "link"
			}
			addresses = append(addresses, object{"family": family, "scope": scope, "address": ip.IP.String(), "netmask": strconv.Itoa(bits)})
		}
		state, kind := "down", "broadcast"
		if d.Flags&net.FlagUp != 0 {
			state = "up"
		}
		if d.Flags&net.FlagLoopback != 0 {
			kind = "loopback"
		}
		interfaces[d.Name] = object{"state": state, "type": kind, "addresses": addresses, "mtu": d.MTU, "hwaddr": d.HardwareAddr.String(), "counters": object{"bytes_received": n[0], "bytes_sent": n[1], "packets_received": n[2], "packets_sent": n[3], "errors_received": n[4], "errors_sent": n[5]}}
	}
	available := min(s.Total, (s.Free+s.Inactive)*s.Page)
	if r.URL.Path == "/1.0/state" {
		reply(w, object{"processes": s.Processes, "network": interfaces, "cpu": object{"usage": busy * (1e9 / s.Hz)}, "memory": object{"usage": s.Total - available, "total": s.Total}, "disk": object{"root": object{"usage": (s.Blocks - s.Unused) * s.Block, "total": s.Blocks * s.Block}}})
		return
	}
	reply(w, object{"cpus": len(s.CPU), "cpu_seconds_total": cpu, "procs_total": s.Processes, "network": network,
		"filesystem": object{"root": object{"mountpoint": "/", "fstype": s.Type, "filesystem_avail_bytes": s.Avail * s.Block, "filesystem_free_bytes": s.Unused * s.Block, "filesystem_size_bytes": s.Blocks * s.Block}},
		"memory":     object{"memory_mem_total_bytes": s.Total, "memory_mem_available_bytes": available, "memory_mem_free_bytes": s.Free * s.Page, "memory_active_bytes": s.Active * s.Page, "memory_inactive_bytes": s.Inactive * s.Page}})
}
