from __future__ import annotations

import base64
import hashlib
import json
import mimetypes
import os
import time
import uuid
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent
ASSET_DIR = ROOT_DIR / "assets" / "images"
STORE_FILE = ROOT_DIR / "gallery-items.json"

ASSET_DIR.mkdir(parents=True, exist_ok=True)
if not STORE_FILE.exists():
    STORE_FILE.write_text("[]", encoding="utf-8")


def normalize_store(items: list[dict]) -> list[dict]:
    normalized = []
    for index, item in enumerate(items):
        if not isinstance(item, dict):
            continue
        normalized_item = dict(item)
        normalized_item.setdefault("id", f"legacy-{index}-{uuid.uuid4().hex[:8]}")
        normalized.append(normalized_item)
    return normalized


def deduplicate_store(items: list[dict]) -> list[dict]:
    unique_by_image: dict[str, dict] = {}
    deduplicated: list[dict] = []

    for item in normalize_store(items):
        image_path = str(item.get("image", "")).strip()
        if not image_path:
            continue

        existing = unique_by_image.get(image_path)
        if existing is None:
            unique_by_image[image_path] = item
            deduplicated.append(item)
            continue

        if bool(item.get("favorite")) and not bool(existing.get("favorite")):
            existing["favorite"] = True

    return deduplicated


def hydrate_missing_assets(items: list[dict]) -> list[dict]:
    existing_images = {item.get("image") for item in items if isinstance(item, dict) and item.get("image")}
    added = False
    hydrated = list(items)

    for file_path in sorted(ASSET_DIR.iterdir()):
        if not file_path.is_file():
            continue

        relative_image = f"/assets/images/{file_path.name}"
        if relative_image in existing_images:
            continue

        hydrated.insert(0, {
            "id": uuid.uuid4().hex,
            "image": relative_image,
            "captured": time.strftime("%Y-%m-%d"),
            "uploaded": time.strftime("%Y-%m-%d"),
            "description": file_path.stem,
            "favorite": False,
        })
        added = True
        existing_images.add(relative_image)

    if added:
        save_store(hydrated)
    return hydrated


def load_store() -> list[dict]:
    try:
        with STORE_FILE.open("r", encoding="utf-8") as handle:
            data = json.load(handle)
        items = data if isinstance(data, list) else []
        normalized = normalize_store(items)
        if len(normalized) != len(items):
            save_store(normalized)
        elif any("id" not in item for item in items):
            save_store(normalized)

        hydrated = hydrate_missing_assets(normalized)
        deduped = deduplicate_store(hydrated)
        if len(deduped) != len(hydrated):
            save_store(deduped)
        return deduped
    except Exception:
        seeded = hydrate_missing_assets([])
        deduped = deduplicate_store(seeded)
        if len(deduped) != len(seeded):
            save_store(deduped)
        return deduped


def save_store(items: list[dict]) -> None:
    with STORE_FILE.open("w", encoding="utf-8") as handle:
        json.dump(normalize_store(items), handle, indent=2)


def parse_data_url(image_data: str) -> tuple[bytes, str]:
    if not image_data.startswith("data:") or "," not in image_data:
        raise ValueError("image must be a valid data URL")

    header, encoded = image_data.split(",", 1)
    mimetype = header.replace("data:", "").split(";", 1)[0]
    extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/webp": "webp",
        "image/bmp": "bmp",
    }.get(mimetype, "png")

    image_bytes = base64.b64decode(encoded)
    return image_bytes, extension


def save_gallery_item(payload: dict) -> dict:
    image_data = payload.get("image", "")
    description = str(payload.get("description", "")).strip()
    captured = str(payload.get("captured", "")).strip()
    uploaded = str(payload.get("uploaded", "")).strip()

    if not image_data or not description or not captured or not uploaded:
        raise ValueError("image, description, captured date, and upload date are required")

    image_bytes, extension = parse_data_url(image_data)
    image_hash = hashlib.sha256(image_bytes).hexdigest()
    matching_asset = None

    for asset in ASSET_DIR.iterdir():
        if not asset.is_file():
            continue
        try:
            existing_hash = hashlib.sha256(asset.read_bytes()).hexdigest()
        except Exception:
            continue
        if existing_hash == image_hash:
            matching_asset = asset
            break

    if matching_asset is not None:
        filename = matching_asset.name
    else:
        filename = f"{int(time.time() * 1000)}-{uuid.uuid4().hex[:8]}.{extension}"
        image_path = ASSET_DIR / filename
        image_path.write_bytes(image_bytes)

    item = {
        "id": uuid.uuid4().hex,
        "image": f"/assets/images/{filename}",
        "captured": captured,
        "uploaded": uploaded,
        "description": description,
    }

    items = load_store()
    if any(existing.get("image") == item["image"] for existing in items):
        existing_item = next(existing for existing in items if existing.get("image") == item["image"])
        existing_item["description"] = description
        existing_item["captured"] = captured
        existing_item["uploaded"] = uploaded
        save_store(items)
        return existing_item

    items.insert(0, item)
    save_store(items)
    return item


def delete_gallery_item(item_id: str) -> list[dict]:
    items = load_store()
    remaining = []
    removed = False

    for item in items:
        if item.get("id") == item_id:
            removed = True
            image_path = ROOT_DIR / str(item.get("image", "")).lstrip("/")
            if image_path.exists():
                image_path.unlink()
            continue
        remaining.append(item)

    if not removed:
        raise ValueError("gallery item not found")

    save_store(remaining)
    return remaining


def toggle_favorite(item_id: str, favorite: bool) -> list[dict]:
    items = load_store()
    updated = []
    found = False

    for item in items:
        if item.get("id") == item_id:
            item = dict(item)
            item["favorite"] = bool(favorite)
            found = True
        updated.append(item)

    if not found:
        raise ValueError("gallery item not found")

    save_store(updated)
    return updated


def update_gallery_item(item_id: str, payload: dict) -> list[dict]:
    items = load_store()
    updated = []
    found = False

    for item in items:
        if item.get("id") == item_id:
            item = dict(item)
            if "description" in payload:
                item["description"] = str(payload.get("description", "")).strip() or item.get("description", "")
            if "captured" in payload:
                item["captured"] = str(payload.get("captured", "")).strip()
            if "uploaded" in payload:
                item["uploaded"] = str(payload.get("uploaded", "")).strip()
            found = True
        updated.append(item)

    if not found:
        raise ValueError("gallery item not found")

    save_store(updated)
    return updated


class GalleryHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return

    def _send_json(self, status_code: int, payload: object) -> None:
        encoded = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def _serve_file(self, file_path: Path) -> None:
        if not file_path.exists() or not file_path.is_file():
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            return

        mime_type, _ = mimetypes.guess_type(str(file_path))
        if mime_type is None:
            mime_type = "application/octet-stream"

        content = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/gallery":
            self._send_json(HTTPStatus.OK, load_store())
            return

        if parsed.path.startswith("/assets/images/"):
            relative_path = parsed.path.lstrip("/")
            asset_path = ROOT_DIR / relative_path
            self._serve_file(asset_path)
            return

        requested_path = parsed.path.strip("/") or "index.html"
        safe_path = (ROOT_DIR / requested_path).resolve()
        if ROOT_DIR not in safe_path.parents and safe_path != ROOT_DIR:
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
            return

        self._serve_file(safe_path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/gallery":
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(content_length) if content_length else b""

        try:
            payload = json.loads(body.decode("utf-8"))
            item = save_gallery_item(payload)
            self._send_json(HTTPStatus.CREATED, {"item": item, "items": load_store()})
        except Exception as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/gallery/"):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            return

        item_id = parsed.path.split("/api/gallery/", 1)[1]
        if item_id.endswith("/favorite"):
            item_id = item_id.split("/favorite", 1)[0]
            content_length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(content_length) if content_length else b""

            try:
                payload = json.loads(body.decode("utf-8"))
                items = toggle_favorite(item_id, payload.get("favorite", False))
                self._send_json(HTTPStatus.OK, {"items": items})
            except Exception as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(content_length) if content_length else b""

        try:
            payload = json.loads(body.decode("utf-8"))
            items = update_gallery_item(item_id, payload)
            self._send_json(HTTPStatus.OK, {"items": items})
        except Exception as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/gallery/"):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "not found"})
            return

        item_id = parsed.path.split("/api/gallery/", 1)[1]
        try:
            items = delete_gallery_item(item_id)
            self._send_json(HTTPStatus.OK, {"items": items})
        except Exception as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 8000), GalleryHandler)
    print("Serving gallery website at http://127.0.0.1:8000")
    server.serve_forever()
