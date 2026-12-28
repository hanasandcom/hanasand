// Unix-only gateway for the Hanasand API. Both upstream sockets are root-equivalent.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"os"
	"regexp"
	"strings"
	"time"
)

const pd = "/var/lib/hanasand-pd"
const mainDir = "/var/snap/lxd/common/lxd"
const instances = "/1.0/instances"

var valid = regexp.MustCompile("^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$")

func transport(dir string) *http.Transport {
	return &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
		return (&net.Dialer{Timeout: 3 * time.Second}).DialContext(ctx, "unix", dir+"/unix.socket")
	}, DisableCompression: true}
}

var primary, venus = transport(mainDir), transport(pd)

func forward(t http.RoundTripper) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{Transport: t, Director: func(r *http.Request) { r.URL.Scheme = "http"; r.URL.Host = "localhost"; r.Host = "localhost" }, FlushInterval: -1}
}

var shared, desktop = forward(primary), forward(venus)

func handle(w http.ResponseWriter, r *http.Request) {
	p := r.URL.Path
	if project := r.URL.Query().Get("project"); project != "" && project != "default" {
		shared.ServeHTTP(w, r)
		return
	}
	fail := func() { http.Error(w, "VM runtime unavailable", 502) }
	if p == instances && r.Method == "POST" {
		b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 16<<20))
		if e != nil {
			http.Error(w, "Invalid creation request", 400)
			return
		}
		r.Body.Close()
		r.Body = io.NopCloser(bytes.NewReader(b))
		var req struct{ Source struct{ Alias string } }
		if json.Unmarshal(b, &req) == nil && req.Source.Alias == "hanasand-puredarwin-vm" {
			desktop.ServeHTTP(w, r)
			return
		}
	}
	if strings.HasPrefix(p, instances+"/") {
		name := strings.Split(strings.TrimPrefix(p, instances+"/"), "/")[0]
		if valid.MatchString(name) {
			_, e := os.Lstat(pd + "/virtual-machines/" + name)
			if e == nil {
				desktop.ServeHTTP(w, r)
				return
			}
			if !os.IsNotExist(e) {
				fail()
				return
			}
		}
	}
	if strings.HasPrefix(p, "/1.0/operations/") {
		id := strings.Split(strings.TrimPrefix(p, "/1.0/operations/"), "/")[0]
		if valid.MatchString(id) {
			ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
			defer cancel()
			probe, _ := http.NewRequestWithContext(ctx, "GET", "http://localhost/1.0/operations/"+id, nil)
			resp, err := primary.RoundTrip(probe)
			if err != nil {
				fail()
				return
			}
			io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			if resp.StatusCode == 404 {
				desktop.ServeHTTP(w, r)
				return
			}
		}
	}
	if p == instances && r.Method == "GET" && r.URL.Query().Get("all-projects") != "true" {
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		var combined []json.RawMessage
		for _, t := range []*http.Transport{primary, venus} {
			q := r.Clone(ctx)
			q.URL.Scheme = "http"
			q.URL.Host = "localhost"
			q.Header.Del("Accept-Encoding")
			resp, e := t.RoundTrip(q)
			if e != nil {
				fail()
				return
			}
			var body struct{ Metadata []json.RawMessage }
			e = json.NewDecoder(resp.Body).Decode(&body)
			resp.Body.Close()
			if e != nil || resp.StatusCode != 200 {
				fail()
				return
			}
			combined = append(combined, body.Metadata...)
		}
		if combined == nil {
			combined = []json.RawMessage{}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{"type": "sync", "status": "Success", "status_code": 200, "metadata": combined})
		return
	}
	shared.ServeHTTP(w, r)
}
func main() {
	path := "/run/hanasand-pd/lxd.sock"
	if e := os.Remove(path); e != nil && !os.IsNotExist(e) {
		log.Fatal(e)
	}
	l, e := net.Listen("unix", path)
	if e != nil {
		log.Fatal(e)
	}
	if e = os.Chmod(path, 0600); e != nil {
		log.Fatal(e)
	}
	log.Fatal((&http.Server{Handler: http.HandlerFunc(handle), ReadHeaderTimeout: 10 * time.Second}).Serve(l))
}
