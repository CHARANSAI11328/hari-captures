"""Run with python studio.py. Moderate with python studio.py pending / approve ID / reject ID."""
import argparse
import json
import mimetypes
import sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
PUBLIC = {p.name for p in ROOT.glob("*.html")} | {"studio.css", "studio.js", "admin.css", "admin.js", "cms-sync.js", "supabase-config.js", "logo-intro/hc-intro.mp4"}
PUBLIC.update("images/" + p.name for p in (ROOT / "images").iterdir() if p.suffix in {".webp", ".jpeg"})
CMS_INJECT = b'<script defer src="supabase-config.js"></script><script defer src="cms-sync.js"></script></body>'

def connect():
    db = sqlite3.connect(ROOT / "client-reviews.sqlite3")
    db.row_factory = sqlite3.Row
    return db

class Site(BaseHTTPRequestHandler):
    def respond(self, status, data, kind):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/api/reviews":
            with connect() as db:
                rows = db.execute("SELECT name,rating,message FROM reviews WHERE state='approved' ORDER BY id DESC")
                self.respond(200, json.dumps([dict(row) for row in rows]).encode(), "application/json")
        elif (name := ("admin.html" if path in ("/admin", "/admin/") else (path.lstrip("/") or "index.html"))) in PUBLIC:
            data = (ROOT / name).read_bytes()
            if name.endswith(".html") and name != "admin.html":
                data = data.replace(b"</body>", CMS_INJECT, 1)
            self.respond(200, data, mimetypes.guess_type(name)[0] or "application/octet-stream")
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != "/api/reviews":
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 16384 or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(self.rfile.read(size))
            name, message = data["name"].strip(), data["message"].strip()
            if not (0 < len(name) <= 60 and 0 < len(message) <= 1500 and data["consent"] == "on" and data["rating"] in ("1","2","3","4","5")):
                raise ValueError
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.send_error(400)
        with connect() as db:
            db.execute("INSERT INTO reviews(name,rating,message) VALUES(?,?,?)", (name, int(data["rating"]), message))
        self.respond(201, b'{"status":"pending"}', "application/json")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=["serve","pending","approve","reject"], default="serve")
    parser.add_argument("id", nargs="?", type=int)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with connect() as db:
        db.execute("CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY,name TEXT,rating INTEGER,message TEXT,state TEXT DEFAULT 'pending')")
        if args.action == "pending":
            for row in db.execute("SELECT id,name,rating,message FROM reviews WHERE state='pending'"):
                print(json.dumps(dict(row)))
        elif args.action in ("approve","reject"):
            if args.id is None:
                parser.error("Supply the review ID from pending.")
            state = "approved" if args.action == "approve" else "rejected"
            changed = db.execute("UPDATE reviews SET state=? WHERE id=? AND state='pending'", (state,args.id)).rowcount
            print(state if changed else "No pending review with that ID.")
    if args.action == "serve":
        print(f"Open http://localhost:{args.port}", flush=True)
        ThreadingHTTPServer(("127.0.0.1",args.port), Site).serve_forever()
