"""Tiny local helper: serves the goat list to the browser test page and saves the features the page computes."""
import json, http.server
HERE = __import__("pathlib").Path(__file__).parent
class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "*"); self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
    def do_OPTIONS(self): self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        body = (HERE / "goats_photo3.json").read_bytes()
        self.send_response(200); self._cors(); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        n = int(self.headers["Content-Length"]); data = self.rfile.read(n)
        with open(HERE / "browser_features.jsonl", "ab") as f: f.write(data.replace(b"\n", b"") + b"\n")
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.HTTPServer(("127.0.0.1", 8750), H).serve_forever()
