from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200 if self.path in ("/", "/ready") else 404)
        self.end_headers()
        self.wfile.write(b"Ready\n")


ThreadingHTTPServer(("0.0.0.0", 3000), Handler).serve_forever()
