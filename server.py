#!/usr/bin/env python3
"""
Local Web Studio & Verification Server for Abedhya Certificate Generator.
Zero external web dependencies — uses Python's built-in http.server.
"""

from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import mimetypes
import re
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from reportlab.graphics import renderSVG
from reportlab.graphics.barcode import qr
from reportlab.graphics.shapes import Drawing

import generate

ROOT_DIR = Path(__file__).resolve().parent
WEB_DIR = ROOT_DIR / "web"
ASSETS_DIR = ROOT_DIR / "assets"
UPLOADS_DIR = ASSETS_DIR / "uploads"
CONFIG_PATH = ROOT_DIR / "config" / "institution.json"
EVENTS_DIR = ROOT_DIR / "events"
OUTPUT_DIR = ROOT_DIR / "output"


def safe_subpath(base: Path, rel: str) -> Path | None:
    """Resolve rel under base and reject path traversal."""
    clean = rel.lstrip("/")
    candidate = (base / clean).resolve()
    try:
        candidate.relative_to(base.resolve())
        return candidate
    except ValueError:
        return None


def list_events() -> list[dict[str, Any]]:
    """Load all events under events/ with their recipients."""
    events: list[dict[str, Any]] = []
    if not EVENTS_DIR.exists():
        return events
    for folder in sorted(EVENTS_DIR.iterdir()):
        if not folder.is_dir():
            continue
        ev_file = folder / "event.json"
        if not ev_file.exists():
            continue
        ev_data = generate.load_json(ev_file)
        recipients: list[dict[str, str]] = []
        csv_file = folder / "recipients.csv"
        if csv_file.exists():
            with csv_file.open("r", encoding="utf-8-sig", newline="") as fh:
                for row in csv.DictReader(fh):
                    recipients.append(
                        {
                            "cert_id": (row.get("cert_id") or row.get("id") or "").strip(),
                            "name": (row.get("name") or "").strip(),
                            "email": (row.get("email") or "").strip(),
                            "team_name": (row.get("team_name") or "").strip(),
                            "tier": generate.normalize_tier(row.get("tier", "participant")),
                            "track": (row.get("track") or "").strip(),
                            "affiliation": (row.get("affiliation") or "").strip(),
                        }
                    )
        events.append({"slug": folder.name, "event": ev_data, "recipients": recipients})
    return events


def save_uploaded_data_url(data_url: str, stem: str) -> str:
    """Persist a base64 data URL (png/jpg/svg) into assets/uploads and return relative path."""
    match = re.match(r"^data:image/(png|jpeg|jpg|svg\+xml|webp);base64,(.+)$", data_url)
    if not match:
        raise ValueError("Unsupported image format")
    ext_map = {"png": ".png", "jpeg": ".jpg", "jpg": ".jpg", "svg+xml": ".svg", "webp": ".webp"}
    ext = ext_map[match.group(1)]
    raw = base64.b64decode(match.group(2))
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    safe_stem = generate.slugify(stem)
    out_path = UPLOADS_DIR / f"{safe_stem}{ext}"
    out_path.write_bytes(raw)
    return str(out_path.relative_to(ROOT_DIR))


def qr_svg_bytes(data: str) -> bytes:
    """Render an inline SVG QR code for the given payload."""
    widget = qr.QrCodeWidget(data or "ABEDHYA")
    bounds = widget.getBounds()
    w = bounds[2] - bounds[0]
    h = bounds[3] - bounds[1]
    size = 140.0
    d = Drawing(size, size, transform=[size / w, 0, 0, size / h, 0, 0])
    d.add(widget)
    return renderSVG.drawToString(d).encode("utf-8")


class StudioHandler(BaseHTTPRequestHandler):
    """HTTP handler for the Web Studio, Verification Portal, and PDF generation API."""

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def send_json(self, payload: Any, status: int = 200) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path: Path) -> None:
        if not path.exists() or not path.is_file():
            self.send_error(404, "Not found")
            return
        ctype, _ = mimetypes.guess_type(str(path))
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        req_path = parsed.path

        if req_path == "/api/state":
            institution = generate.load_json(CONFIG_PATH)
            self.send_json({"institution": institution, "events": list_events()})
            return

        if req_path == "/api/qr":
            params = urllib.parse.parse_qs(parsed.query)
            data = params.get("data", ["ABEDHYA"])[0]
            svg = qr_svg_bytes(data)
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(svg)))
            self.end_headers()
            self.wfile.write(svg)
            return

        if req_path.startswith("/assets/"):
            target = safe_subpath(ASSETS_DIR, req_path[len("/assets/"):])
            if target:
                self.send_file(target)
                return

        if req_path.startswith("/output/"):
            target = safe_subpath(OUTPUT_DIR, req_path[len("/output/"):])
            if target:
                self.send_file(target)
                return

        rel_web = "index.html" if req_path in ("", "/") else req_path.lstrip("/")
        target = safe_subpath(WEB_DIR, rel_web)
        if target and target.exists():
            self.send_file(target)
            return
        self.send_error(404, "Not found")

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        try:
            body = self.read_json_body()
        except Exception as exc:
            self.send_json({"error": f"Invalid JSON: {exc}"}, status=400)
            return

        if parsed.path == "/api/save-config":
            institution = body.get("institution")
            if not isinstance(institution, dict):
                self.send_json({"error": "Missing institution object"}, status=400)
                return
            CONFIG_PATH.write_text(json.dumps(institution, indent=2), encoding="utf-8")
            self.send_json({"ok": True, "institution": institution})
            return

        if parsed.path == "/api/upload-image":
            data_url = body.get("data_url", "")
            stem = body.get("name", "asset")
            try:
                rel_path = save_uploaded_data_url(data_url, stem)
                self.send_json({"ok": True, "path": rel_path})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=400)
            return

        if parsed.path == "/api/generate":
            institution = body.get("institution")
            slug = generate.slugify(body.get("event_slug") or "custom-event")
            event_data = body.get("event") or {}
            recipients = body.get("recipients") or []

            if isinstance(institution, dict):
                CONFIG_PATH.write_text(json.dumps(institution, indent=2), encoding="utf-8")

            event_dir = EVENTS_DIR / slug
            event_dir.mkdir(parents=True, exist_ok=True)
            (event_dir / "event.json").write_text(json.dumps(event_data, indent=2), encoding="utf-8")

            buf = io.StringIO()
            fieldnames = ["cert_id", "name", "email", "team_name", "tier", "track", "affiliation"]
            writer = csv.DictWriter(buf, fieldnames=fieldnames)
            writer.writeheader()
            for r in recipients:
                if (r.get("name") or "").strip():
                    writer.writerow({k: (r.get(k) or "").strip() for k in fieldnames})
            (event_dir / "recipients.csv").write_text(buf.getvalue(), encoding="utf-8")

            try:
                summary = generate.generate_event(event_dir, CONFIG_PATH, OUTPUT_DIR)
                combined_rel = Path(summary["combined_pdf"]).relative_to(OUTPUT_DIR)
                manifest_rel = Path(summary["manifest"]).relative_to(OUTPUT_DIR)
                summary["combined_url"] = f"/output/{combined_rel.as_posix()}"
                summary["manifest_url"] = f"/output/{manifest_rel.as_posix()}"
                self.send_json({"ok": True, "summary": summary})
            except Exception as exc:
                self.send_json({"error": str(exc)}, status=400)
            return

        self.send_error(404, "Endpoint not found")


def main() -> None:
    parser = argparse.ArgumentParser(description="Abedhya Certificate Studio Server")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (use 0.0.0.0 for LAN/phone)")
    parser.add_argument("--port", type=int, default=8765, help="Port to listen on (default: 8765)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), StudioHandler)
    print(f"Abedhya Certificate Studio running at http://{args.host}:{args.port}/")
    print(f"Verification Portal available at   http://{args.host}:{args.port}/verify.html")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
        server.server_close()


if __name__ == "__main__":
    main()
