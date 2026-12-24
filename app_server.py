import base64
import json
import mimetypes
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from pipeline_py import CreatorPulseEngine, generate_sample_csv

PORT = int(os.environ.get("PORT", "4173"))
ROOT = os.path.dirname(os.path.abspath(__file__))

ENGINE = CreatorPulseEngine()
ENGINE_LOCK = threading.Lock()

# Initialize with sample dataset on startup
with ENGINE_LOCK:
    ENGINE.ingest_and_run(generate_sample_csv(), filename="sample_creatorpulse.csv", contamination=0.05)


class CreatorPulseHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _send_json(self, code: int, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/state":
            with ENGINE_LOCK:
                return self._send_json(200, ENGINE.get_state_payload())

        if path == "/api/export/zip":
            with ENGINE_LOCK:
                data = ENGINE.build_reports_zip()
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="CreatorPulse_AI_Reports.zip"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        rel = "index.html" if path == "/" else path.lstrip("/")
        file_path = os.path.abspath(os.path.join(ROOT, rel))
        if not file_path.startswith(ROOT) or not os.path.isfile(file_path):
            self.send_error(404, "Not found")
            return

        mime, _ = mimetypes.guess_type(file_path)
        if file_path.endswith(".js"):
            mime = "application/javascript; charset=utf-8"
        elif file_path.endswith(".css"):
            mime = "text/css; charset=utf-8"
        elif file_path.endswith(".html"):
            mime = "text/html; charset=utf-8"

        with open(file_path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if path == "/api/upload":
                data = self._read_json()
                filename = data.get("filename", "uploaded.csv")
                contamination = float(data.get("contamination", 0.05))
                file_b64 = data.get("fileBase64")
                if file_b64:
                    file_bytes = base64.b64decode(file_b64)
                else:
                    file_bytes = str(data.get("csvText", "")).encode("utf-8")
                with ENGINE_LOCK:
                    payload = ENGINE.ingest_uploaded_file(file_bytes, filename=filename, contamination=contamination)
                return self._send_json(200, payload)

            if path == "/api/reset":
                with ENGINE_LOCK:
                    payload = ENGINE.ingest_and_run(generate_sample_csv(), filename="sample_creatorpulse.csv", contamination=0.05)
                return self._send_json(200, payload)

            if path == "/api/predict":
                data = self._read_json()
                with ENGINE_LOCK:
                    views = ENGINE.predict_post(
                        platform=data.get("platform", "instagram"),
                        category=data.get("category", "Tech"),
                        followers=float(data.get("followers", 100000)),
                        weekday=int(data.get("weekday", 4)),
                        caption=data.get("caption", ""),
                    )
                return self._send_json(200, {"predicted_views": views})

            if path == "/api/anomalies":
                data = self._read_json()
                contamination = float(data.get("contamination", 0.05))
                with ENGINE_LOCK:
                    anomalies = ENGINE.compute_anomalies(contamination)
                return self._send_json(200, {"anomalies": anomalies})

            if path == "/api/budget":
                data = self._read_json()
                budget = float(data.get("budget", 12000))
                platform = data.get("platform", "all")
                with ENGINE_LOCK:
                    result = ENGINE.optimize_budget(budget, platform)
                return self._send_json(200, result)

            if path == "/api/what-if":
                data = self._read_json()
                with ENGINE_LOCK:
                    roster = ENGINE.run_what_if(
                        action=data.get("action", "remove"),
                        target_creator=data.get("target_creator", ""),
                        replacement_creator=data.get("replacement_creator"),
                    )
                return self._send_json(200, {"roster": roster})

            self.send_error(404, "Endpoint not found")
        except Exception as exc:
            self._send_json(400, {"error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), CreatorPulseHandler)
    print(f"CreatorPulse AI — Python ML Server running at http://127.0.0.1:{PORT}", flush=True)
    server.serve_forever()
