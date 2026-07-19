# ourcornertalks — Alina Gallery

A minimal, dark-themed, image-first photo gallery website with a lightweight
Python backend. No frameworks, no build step — just static HTML/CSS/JS on the
front end and a single-file `http.server`-based API on the back end.

- **Home page** with a hero section and a simple contact form.
- **Gallery page** where images can be uploaded, previewed, described,
  favourited, downloaded, and deleted.
- **Local-first fallback**: if the backend API is unreachable, the gallery
  keeps working using `localStorage` and a small set of placeholder images.

---

## Table of Contents

- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Getting Started](#getting-started)
- [File-by-File Documentation](#file-by-file-documentation)
  - [server.py](#serverpy)
  - [app.js](#appjs)
  - [index.html](#indexhtml)
  - [gallery.html](#galleryhtml)
  - [styles.css](#stylescss)
  - [gallery-items.json](#gallery-itemsjson)
- [API Reference](#api-reference)
- [Data Model](#data-model)
- [Known Limitations](#known-limitations)
- [License](#license)

---

## Project Structure

.
├── index.html            # Home page (hero + contact form)
├── gallery.html           # Gallery page (grid, favourites, upload modal)
├── styles.css              # Shared dark-theme styling for both pages
├── app.js                  # Front-end logic: rendering, uploads, API calls
├── server.py                # Zero-dependency Python HTTP server + JSON API
├── gallery-items.json        # Persisted gallery metadata (auto-created/updated)
├── assets/
│   └── images/               # Uploaded image files (created at runtime)
├── .gitignore
├── LICENSE
└── README.md

## Requirements

- Python 3.9+ (standard library only — no `pip install` needed)
- Any modern browser
- No Node.js, database, or external services required

## Getting Started

```bash
# 1. Clone the repository
git clone <your-repo-url>
cd <your-repo-folder>

# 2. Run the server
python server.py

# 3. Open the site
# Visit http://127.0.0.1:8000 in your browser
```

The server automatically:

- Creates the `assets/images/` directory if it doesn't exist.
- Creates `gallery-items.json` (seeded as `[]`) if it doesn't exist.
- Picks up any images already sitting in `assets/images/` and adds them to
  the gallery on first load (see [`hydrate_missing_assets`](#serverpy)).

## File-by-File Documentation

### `server.py`

A dependency-free HTTP server (built on `http.server.ThreadingHTTPServer`)
that serves the static site **and** exposes a small JSON API for managing
gallery items. Runs on `0.0.0.0:8000` by default.

Key responsibilities:

| Function | Purpose |
| `normalize_store(items)` | Ensures every stored item has a stable `id`, generating one for legacy/malformed entries. |
| `deduplicate_store(items)` | Removes duplicate entries that point at the same image path, preserving a `favorite` flag if any duplicate had one. |
| `hydrate_missing_assets(items)` | Scans `assets/images/` and auto-registers any image file not yet present in the JSON store (useful if images are dropped into the folder manually). |
| `load_store()` / `save_store(items)` | Reads/writes `gallery-items.json`, running normalization, hydration, and de-duplication on every load. |
| `parse_data_url(image_data)` | Decodes a base64 `data:` URL (from the browser's `FileReader`) into raw bytes + a file extension. |
| `save_gallery_item(payload)` | Validates and stores a new upload. Uses a SHA-256 hash of the image bytes to avoid saving duplicate files; updates metadata in place if the same image is re-uploaded. |
| `delete_gallery_item(item_id)` | Removes an item's metadata and its image file from disk. |
| `toggle_favorite(item_id, favorite)` | Sets the `favorite` flag on an item. |
| `update_gallery_item(item_id, payload)` | Patches `description`, `captured`, and/or `uploaded` fields. |
| `GalleryHandler` | `BaseHTTPRequestHandler` subclass implementing `GET`, `POST`, `PATCH`, and `DELETE` routes (see [API Reference](#api-reference)). Also serves static files from the project root and blocks path traversal outside of it. |

### `app.js`

All client-side logic for both pages, loaded via `<script src="app.js">`.

- **Data layer**
  - `getItems()` — fetches `/api/gallery`; falls back to `localStorage`
    (`getLocalItems()`) or a hard-coded `fallbackItems` array (Unsplash
    placeholder photos) if the API call fails.
  - `saveItems(items)` / `saveLocalItems(items)` — mirrors the latest known
    state into `localStorage` under the key `ourcornertalks-gallery-items`
    so the gallery still renders offline or if the server is down.
  - `normalizeItems(items)` — guarantees every item has a boolean `favorite`
    and a stable `id`.
- **Rendering**
  - `renderGallery()` — builds the main grid of `.gallery-card` elements,
    wires up preview/edit/download/favourite/delete button listeners.
  - `renderFavoriteGallery(items)` — builds the separate "Favourite Images"
    strip shown at the top of the gallery page.
  - `openPreview(item)` — full-size image preview overlay (click a thumbnail,
    press Escape, or click outside to close).
- **Mutations** (all optimistic against the API, with a `localStorage`
  fallback on failure)
  - Inline description editing (click the description → edit → blur/Enter
    to save via `PATCH /api/gallery/:id`).
  - Favourite / unfavourite (`PATCH /api/gallery/:id/favorite`).
  - Delete (`DELETE /api/gallery/:id`).
  - Download (fetches the image as a `Blob` and triggers a browser download).
- **Upload flow**
  - `handleAddForm(event)` — reads the selected file as a base64 data URL via
    `readImageFile()`, then `POST`s `{ image, captured, description }` to
    `/api/gallery`.
- Right-click / context menu is disabled on all `<img>` elements as a light
  deterrent against casual image saving.

### `index.html`

The home page. Contains:

- A sticky top navigation bar (`Home`, `Gallery`, `Contact`).
- A hero section with a headline and a "View Gallery" call-to-action.
- A `#contact` section with a simple (client-side only — not wired to any
  backend endpoint) email + comment form.
- Loads Google Fonts (`Inter`) and `styles.css` / `app.js`.

### `gallery.html`

The gallery page. Contains:

- The same top navigation, plus an "Add Image" button that opens the upload
  modal.
- A **Favourite Images** strip (`[data-favorites-grid]`) shown above the
  main grid.
- The main image grid (`[data-gallery-grid]`), populated entirely by
  `app.js`.
- An "Add Image" modal (`[data-modal]`) with a form (`[data-add-form]`)
  for file upload, capture date, and a one-line description.

### `styles.css`

A single stylesheet shared by both pages, implementing:

- A dark CSS custom-property theme (`--bg`, `--card`, `--accent`, etc.).
- Sticky/blurred top bar, responsive nav.
- Hero section styling.
- Contact form layout.
- Gallery grid (3-column, responsive down to 1 column on narrow screens),
  card hover effects, inline-edit description field.
- Full-screen image preview overlay.
- Modal dialog styling for the "Add Image" form.
- Responsive breakpoints at `900px` and `640px`.

### `gallery-items.json`

The JSON "database" for gallery metadata. Each entry:

```json
{
  "id": "a533444a5951473b9fed391f949cff95",
  "image": "/assets/images/IMG_20250401_074145_739.webp",
  "captured": "2026-07-19",
  "uploaded": "2026-07-19",
  "description": "The Tree",
  "favorite": false
}
```

This file is created and rewritten automatically by `server.py` — it does
not need to be hand-edited, though it can be seeded with placeholder
entries if desired. **The image files it references must exist under
`assets/images/`** for the gallery to render them correctly.

> ⚠️ Consider whether this file (and the images it points to) should be
> committed to your repository at all — see [Known Limitations](#known-limitations).

## API Reference

All endpoints are served by `server.py` on `http://127.0.0.1:8000`.

| Method | Path | Body | Description |
| `GET` | `/api/gallery` | — | Returns the full list of gallery items. |
| `POST` | `/api/gallery` | `{ image: dataURL, description, captured, uploaded? }` | Adds a new image. Deduplicates by content hash — re-uploading the same image updates its metadata instead of creating a duplicate. |
| `PATCH` | `/api/gallery/:id` | `{ description?, captured?, uploaded? }` | Updates one or more fields on an existing item. |
| `PATCH` | `/api/gallery/:id/favorite` | `{ favorite: boolean }` | Sets the favourite flag on an item. |
| `DELETE` | `/api/gallery/:id` | — | Deletes an item's metadata and its image file. |
| `GET` | `/assets/images/*` | — | Serves an uploaded image file. |
| `GET` | `/*` | — | Serves static site files (`index.html`, `gallery.html`, `styles.css`, `app.js`, etc.) relative to the project root. |

All responses are JSON. Errors return `400 Bad Request` with
`{ "error": "<message>" }`, except unmatched routes which return `404`.

## Data Model

GalleryItem {
  id: string            // unique identifier
  image: string          // path, e.g. "/assets/images/foo.jpg"
  captured: string        // date the photo was taken (YYYY-MM-DD)
  uploaded: string          // date it was uploaded (YYYY-MM-DD)
  description: string        // one-line caption
  favorite: boolean          // whether it appears in the Favourites strip
}

## Known Limitations

- **No authentication** — anyone with access to the running server can
  upload, edit, or delete gallery items. Do not deploy this publicly without
  adding an auth layer.
- **No HTTPS / production hardening** — `server.py` is a development server
  intended for local use, not for production traffic.
- **Contact form is non-functional** — the form on `index.html` has no
  submit handler wired up in `app.js` and does not send data anywhere yet.
- **Uploaded images are stored on local disk** — `assets/images/` should
  typically be excluded from version control (see `.gitignore`) unless you
  intend to ship a fixed set of sample photos.

## License

Released under the [MIT License](LICENSE).
