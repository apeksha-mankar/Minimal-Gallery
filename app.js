const STORAGE_KEY = 'ourcornertalks-gallery-items';
const API_URL = '/api/gallery';

const fallbackItems = [
  {
    image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80',
    captured: '2025-04-12',
    uploaded: '2025-04-18',
    description: 'Quiet frames and soft gradients in the evening light.'
  },
  {
    image: 'https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=900&q=80',
    captured: '2025-02-03',
    uploaded: '2025-02-06',
    description: 'A clean composition of shadow, line, and stillness.'
  },
  {
    image: 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80',
    captured: '2025-01-20',
    uploaded: '2025-01-25',
    description: 'Minimal movement with a slow, cinematic rhythm.'
  },
  {
    image: 'https://images.unsplash.com/photo-1493246318656-5bfd4cfb29b8?auto=format&fit=crop&w=900&q=80',
    captured: '2025-03-05',
    uploaded: '2025-03-09',
    description: 'Texture and negative space in one precise frame.'
  },
  {
    image: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=900&q=80',
    captured: '2025-05-08',
    uploaded: '2025-05-10',
    description: 'Muted tones, subtle depth, and a restrained mood.'
  },
  {
    image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=80',
    captured: '2025-06-14',
    uploaded: '2025-06-17',
    description: 'An image built around silence, contrast, and calm.'
  }
];

function getLocalItems() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return fallbackItems;
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length ? parsed : fallbackItems;
  } catch {
    return fallbackItems;
  }
}

function saveLocalItems(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

async function getItems() {
  try {
    const response = await fetch(API_URL);
    if (response.ok) {
      const serverItems = await response.json();
      if (Array.isArray(serverItems) && serverItems.length) {
        saveLocalItems(serverItems);
        return serverItems;
      }
    }
  } catch {
    // Fall back to browser storage when the server API is unavailable.
  }

  return getLocalItems();
}

async function saveItems(items) {
  saveLocalItems(items);
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read image file'));
    reader.readAsDataURL(file);
  });
}

function downloadImage(src, filename) {
  fetch(src)
    .then((response) => response.blob())
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    })
    .catch(() => {
      alert('Unable to download this image right now.');
    });
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeItems(items) {
  return items.map((item, index) => ({
    ...item,
    favorite: Boolean(item.favorite),
    id: item.id || `local-${index}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
  }));
}

function renderFavoriteGallery(items) {
  const favoritesGrid = document.querySelector('[data-favorites-grid]');
  if (!favoritesGrid) return;

  const favorites = items.filter((item) => item.favorite);
  favoritesGrid.innerHTML = favorites.length
    ? favorites.map((item) => `
      <article class="gallery-card">
        <div class="gallery-media">
          <button class="gallery-media-button" type="button" data-preview="${item.id}">
            <img src="${item.image}" alt="${escapeHtml(item.description)}" loading="lazy" draggable="false">
          </button>
        </div>
        <div class="gallery-body">
          <button class="gallery-description" type="button" data-edit-description="${item.id}">${escapeHtml(item.description)}</button>
          <div class="meta-grid">
            <div>
              <div class="meta-label">Date Captured</div>
              <div class="meta-value">${formatDate(item.captured)}</div>
            </div>
          </div>
          <div class="gallery-actions">
            <button class="gallery-favorite remove" type="button" data-remove-favorite="${item.id}">Remove favourite</button>
          </div>
        </div>
      </article>
    `).join('')
    : '<p class="section-subtext">No favourite images yet.</p>';
}

async function renderGallery() {
  const grid = document.querySelector('[data-gallery-grid]');
  if (!grid) return;

  const items = normalizeItems(await getItems());
  await saveItems(items);
  renderFavoriteGallery(items);

  grid.innerHTML = items.map((item, index) => `
    <article class="gallery-card">
      <div class="gallery-media">
        <button class="gallery-media-button" type="button" data-preview="${item.id}">
          <img src="${item.image}" alt="${escapeHtml(item.description)}" loading="lazy" draggable="false">
        </button>
      </div>
      <div class="gallery-body">
        <button class="gallery-description" type="button" data-edit-description="${item.id}">${escapeHtml(item.description)}</button>
        <div class="meta-grid">
          <div>
            <div class="meta-label">Date Captured</div>
            <div class="meta-value">${formatDate(item.captured)}</div>
          </div>
        </div>
        <div class="gallery-actions">
          <button class="gallery-download" type="button" data-download="${index}">Download</button>
          <button class="gallery-favorite ${item.favorite ? 'active' : ''}" type="button" data-favorite="${item.id}">${item.favorite ? 'Unfavourite' : 'Favourite'}</button>
          <button class="gallery-delete" type="button" data-delete="${item.id}">Delete</button>
        </div>
      </div>
    </article>
  `).join('');

  const previewButtons = document.querySelectorAll('[data-preview]');
  previewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const item = items.find((entry) => entry.id === button.dataset.preview);
      if (!item) return;
      openPreview(item);
    });
  });

  const descriptionButtons = document.querySelectorAll('[data-edit-description]');
  descriptionButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const itemId = button.dataset.editDescription;
      const current = items.find((item) => item.id === itemId);
      if (!current) return;

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'gallery-description-input';
      input.value = current.description || '';
      input.maxLength = 160;
      button.replaceWith(input);
      input.focus();
      input.select();

      const saveDescription = async () => {
        const nextDescription = input.value.trim();
        if (!nextDescription) {
          input.replaceWith(button);
          return;
        }

        try {
          const response = await fetch(`${API_URL}/${encodeURIComponent(itemId)}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ description: nextDescription })
          });

          if (!response.ok) {
            throw new Error('Description update failed');
          }

          const result = await response.json();
          const freshItems = Array.isArray(result.items) ? normalizeItems(result.items) : await getItems();
          await saveItems(freshItems);
          await renderGallery();
        } catch {
          const localItems = normalizeItems(getLocalItems()).map((item) => item.id === itemId ? { ...item, description: nextDescription } : item);
          await saveItems(localItems);
          await renderGallery();
        }
      };

      input.addEventListener('blur', saveDescription, { once: true });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          input.blur();
        }
      });
    });
  });

  const buttons = document.querySelectorAll('[data-download]');
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.download);
      const item = items[index];
      if (!item) return;
      const fileName = `ourcornertalks-${index + 1}.jpg`;
      downloadImage(item.image, fileName);
    });
  });

  const favoriteButtons = document.querySelectorAll('[data-favorite]');
  favoriteButtons.forEach((button) => {
    button.addEventListener('click', async () => {
      const itemId = button.dataset.favorite;
      if (!itemId) return;

      const current = items.find((item) => item.id === itemId);
      if (!current) return;

      try {
        const response = await fetch(`${API_URL}/${encodeURIComponent(itemId)}/favorite`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ favorite: !current.favorite })
        });

        if (!response.ok) {
          throw new Error('Favorite request failed');
        }

        const result = await response.json();
        const freshItems = Array.isArray(result.items) ? normalizeItems(result.items) : await getItems();
        await saveItems(freshItems);
        await renderGallery();
      } catch {
        const localItems = normalizeItems(getLocalItems()).map((item) => item.id === itemId ? { ...item, favorite: !item.favorite } : item);
        await saveItems(localItems);
        await renderGallery();
      }
    });
  });

  const removeFavoriteButtons = document.querySelectorAll('[data-remove-favorite]');
  removeFavoriteButtons.forEach((button) => {
    button.addEventListener('click', async () => {
      const itemId = button.dataset.removeFavorite;
      if (!itemId) return;

      try {
        const response = await fetch(`${API_URL}/${encodeURIComponent(itemId)}/favorite`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ favorite: false })
        });

        if (!response.ok) {
          throw new Error('Remove favorite request failed');
        }

        const result = await response.json();
        const freshItems = Array.isArray(result.items) ? normalizeItems(result.items) : await getItems();
        await saveItems(freshItems);
        await renderGallery();
      } catch {
        const localItems = normalizeItems(getLocalItems()).map((item) => item.id === itemId ? { ...item, favorite: false } : item);
        await saveItems(localItems);
        await renderGallery();
      }
    });
  });

  const deleteButtons = document.querySelectorAll('[data-delete]');
  deleteButtons.forEach((button) => {
    button.addEventListener('click', async () => {
      const itemId = button.dataset.delete;
      if (!itemId) return;

      try {
        const response = await fetch(`${API_URL}/${encodeURIComponent(itemId)}`, {
          method: 'DELETE'
        });

        if (!response.ok) {
          throw new Error('Delete request failed');
        }

        const result = await response.json();
        const freshItems = Array.isArray(result.items) ? normalizeItems(result.items) : await getItems();
        await saveItems(freshItems);
        await renderGallery();
      } catch {
        const localItems = normalizeItems(getLocalItems()).filter((item) => item.id !== itemId);
        await saveItems(localItems);
        await renderGallery();
      }
    });
  });
}

function openPreview(item) {
  const previewOverlay = document.createElement('div');
  previewOverlay.className = 'preview-overlay';
  previewOverlay.innerHTML = `
    <div class="preview-card">
      <button class="preview-close" type="button" data-close-preview>Close</button>
      <img src="${item.image}" alt="${escapeHtml(item.description)}" class="preview-image" draggable="false">
      <div class="preview-meta">
        <div class="meta-label">Date Captured</div>
        <div class="meta-value">${formatDate(item.captured)}</div>
      </div>
    </div>
  `;

  document.body.appendChild(previewOverlay);
  const closePreview = () => previewOverlay.remove();

  previewOverlay.addEventListener('click', (event) => {
    if (event.target === previewOverlay || event.target.closest('[data-close-preview]')) {
      closePreview();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closePreview();
  }, { once: true });
}

function openModal() {
  const modal = document.querySelector('[data-modal]');
  if (modal) modal.classList.add('open');
}

function closeModal() {
  const modal = document.querySelector('[data-modal]');
  if (modal) modal.classList.remove('open');
}

async function handleAddForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const imageFile = formData.get('imageFile');
  const description = formData.get('description').toString().trim();
  const captured = formData.get('capturedDate').toString();

  if (!imageFile || !description || !captured) return;

  try {
    const image = await readImageFile(imageFile);
    const payload = {
      image,
      captured,
      description
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error('Failed to persist image');
    }

    const result = await response.json();
    const items = Array.isArray(result.items) ? result.items : await getItems();
    await saveItems(items);
    await renderGallery();
    form.reset();
    closeModal();
  } catch {
    alert('Unable to upload the selected image. Please try another file.');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  renderGallery();

  const addButtons = document.querySelectorAll('[data-add-image]');
  addButtons.forEach((button) => button.addEventListener('click', openModal));

  const closeButtons = document.querySelectorAll('[data-close-modal]');
  closeButtons.forEach((button) => button.addEventListener('click', closeModal));

  const modal = document.querySelector('[data-modal]');
  if (modal) {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal();
    });
  }

  const form = document.querySelector('[data-add-form]');
  if (form) form.addEventListener('submit', handleAddForm);

  document.querySelectorAll('img').forEach((img) => {
    img.addEventListener('contextmenu', (event) => event.preventDefault());
  });
});
