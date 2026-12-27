package main

import (
	"crypto/rand"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/creack/pty"
	"github.com/gorilla/websocket"
)

type object = map[string]any
type request struct {
	Command       []string
	Environment   map[string]string
	User, Group   uint32
	Cwd           string
	Interactive   bool
	Width, Height uint16
}
type operation struct {
	sync.Mutex
	id       string
	req      request
	keys     map[string]string
	sockets  map[string]*websocket.Conn
	finished bool
	code     int
}

func (op *operation) snapshot() object {
	status, code, meta := "Running", 103, object{"fds": op.keys}
	if op.finished {
		status, code, meta = "Success", 200, object{"return": op.code}
	}
	return object{"id": op.id, "class": "websocket", "status": status, "status_code": code, "metadata": meta}
}
func reply(w http.ResponseWriter, meta object) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(object{"type": "sync", "status": "Success", "status_code": 200, "metadata": meta})
}
func routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /1.0/sftp", files)
	mux.HandleFunc("GET /1.0/state", guest)
	mux.HandleFunc("GET /1.0/metrics", guest)
	var jobs, events sync.Map
	upgrade := websocket.Upgrader{}
	mux.HandleFunc("GET /1.0/{$}", func(w http.ResponseWriter, r *http.Request) {
		reply(w, object{"environment": object{"server": "lxd-agent"}, "auth": "trusted", "api_version": "1.0", "api_extensions": []string{"container_exec_user_group_cwd"}})
	})
	mux.HandleFunc("GET /1.0", func(w http.ResponseWriter, r *http.Request) {
		reply(w, object{"environment": object{"server": "lxd-agent"}, "auth": "trusted", "api_version": "1.0", "api_extensions": []string{"container_exec_user_group_cwd"}})
	})
	// LXD notifies running guests after user.* config updates. Keep config
	// values out of the operation stream, which is only used for exec.
	mux.HandleFunc("POST /1.0/events", func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, http.MaxBytesReader(w, r.Body, 1<<20)); err != nil {
			http.Error(w, "Invalid event", 400)
			return
		}
		reply(w, object{})
	})
	mux.HandleFunc("GET /1.0/events", func(w http.ResponseWriter, r *http.Request) {
		c, err := upgrade.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer c.Close()
		q := make(chan object, 32)
		events.Store(c, q)
		defer events.Delete(c)
		done := make(chan struct{})
		go func() {
			defer close(done)
			for {
				if _, _, err := c.ReadMessage(); err != nil {
					return
				}
			}
		}()
		for {
			select {
			case <-done:
				return
			case e := <-q:
				c.SetWriteDeadline(time.Now().Add(10 * time.Second))
				if c.WriteJSON(e) != nil {
					return
				}
			}
		}
	})
	finish := func(op *operation, code int) {
		op.Lock()
		op.finished = true
		op.code = code
		for _, c := range op.sockets {
			c.Close()
		}
		event := object{"type": "operation", "timestamp": time.Now(), "metadata": op.snapshot()}
		op.Unlock()
		events.Range(func(k, v any) bool {
			select {
			case v.(chan object) <- event:
			default:
				k.(*websocket.Conn).Close()
			}
			return true
		})
		time.AfterFunc(time.Minute, func() { jobs.Delete(op.id) })
	}
	mux.HandleFunc("POST /1.0/exec", func(w http.ResponseWriter, r *http.Request) {
		op := &operation{id: rand.Text(), keys: map[string]string{"control": rand.Text(), "0": rand.Text()}, sockets: map[string]*websocket.Conn{}}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&op.req) != nil || len(op.req.Command) == 0 {
			http.Error(w, "invalid exec request", 400)
			return
		}
		if !op.req.Interactive {
			op.keys["1"] = rand.Text()
			op.keys["2"] = rand.Text()
		}
		jobs.Store(op.id, op)
		time.AfterFunc(30*time.Second, func() {
			op.Lock()
			defer op.Unlock()
			if len(op.sockets) != len(op.keys) {
				op.finished = true
				op.code = 125
				for _, s := range op.sockets {
					s.Close()
				}
				jobs.Delete(op.id)
			}
		})
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(202)
		json.NewEncoder(w).Encode(object{"type": "async", "status": "Operation created", "status_code": 100, "operation": "/1.0/operations/" + op.id, "metadata": op.snapshot()})
	})
	mux.HandleFunc("GET /1.0/operations/{id}", func(w http.ResponseWriter, r *http.Request) {
		v, ok := jobs.Load(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		op := v.(*operation)
		op.Lock()
		defer op.Unlock()
		reply(w, op.snapshot())
	})
	mux.HandleFunc("GET /1.0/operations/{id}/websocket", func(w http.ResponseWriter, r *http.Request) {
		v, ok := jobs.Load(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		op := v.(*operation)
		op.Lock()
		defer op.Unlock()
		for name, key := range op.keys {
			if op.finished || key != r.URL.Query().Get("secret") || op.sockets[name] != nil {
				continue
			}
			c, err := upgrade.Upgrade(w, r, nil)
			if err != nil {
				return
			}
			c.SetReadLimit(1 << 20)
			op.sockets[name] = c
			if len(op.sockets) == len(op.keys) {
				go func() { finish(op, op.run()) }()
			}
			return
		}
		http.Error(w, "invalid stream", 403)
	})
	return mux
}

type output struct{ c *websocket.Conn }

func (o output) Write(p []byte) (int, error) {
	o.c.SetWriteDeadline(time.Now().Add(30 * time.Second))
	if err := o.c.WriteMessage(websocket.BinaryMessage, p); err != nil {
		return 0, err
	}
	return len(p), nil
}
func input(c *websocket.Conn, w io.Writer) {
	for {
		kind, b, err := c.ReadMessage()
		if err != nil || kind != websocket.BinaryMessage {
			return
		}
		if _, err = w.Write(b); err != nil {
			return
		}
	}
}
func (op *operation) run() int {
	r := op.req
	s := op.sockets
	cmd := exec.Command(r.Command[0], r.Command[1:]...)
	cmd.Dir = r.Cwd
	if cmd.Dir == "" {
		cmd.Dir = "/"
	}
	cmd.Env = []string{"PATH=/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin"}
	for k, v := range r.Environment {
		cmd.Env = append(cmd.Env, k+"="+v)
	}
	if os.Geteuid() == 0 || uint32(os.Geteuid()) != r.User || uint32(os.Getegid()) != r.Group {
		cmd.SysProcAttr = &syscall.SysProcAttr{Credential: &syscall.Credential{Uid: r.User, Gid: r.Group}}
	}
	var terminal *os.File
	var err error
	if r.Interactive {
		terminal, err = pty.StartWithSize(cmd, &pty.Winsize{Rows: r.Height, Cols: r.Width})
		if err != nil {
			return 127
		}
		defer terminal.Close()
		go input(s["0"], terminal)
	} else {
		cmd.Stdout = output{s["1"]}
		cmd.Stderr = output{s["2"]}
		in, err := cmd.StdinPipe()
		if err != nil {
			return 125
		}
		if err = cmd.Start(); err != nil {
			in.Close()
			output{s["2"]}.Write([]byte(err.Error()))
			return 127
		}
		go func() { defer in.Close(); input(s["0"], in) }()
	}
	go func() {
		for {
			var ctl struct {
				Command string
				Signal  int
				Args    map[string]string
			}
			if s["control"].ReadJSON(&ctl) != nil {
				return
			}
			if ctl.Command == "signal" && ctl.Signal > 0 && ctl.Signal < 32 {
				cmd.Process.Signal(syscall.Signal(ctl.Signal))
			}
			if ctl.Command == "window-resize" && terminal != nil {
				w, _ := strconv.ParseUint(ctl.Args["width"], 10, 16)
				h, _ := strconv.ParseUint(ctl.Args["height"], 10, 16)
				pty.Setsize(terminal, &pty.Winsize{Rows: uint16(h), Cols: uint16(w)})
			}
		}
	}()
	if terminal != nil {
		io.Copy(output{s["0"]}, terminal)
	}
	if cmd.Wait() != nil {
		if cmd.ProcessState == nil {
			return 125
		}
		return cmd.ProcessState.ExitCode()
	}
	return 0
}
