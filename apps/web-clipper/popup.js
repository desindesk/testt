const serverEl = document.getElementById('serverUrl');
const boardEl = document.getElementById('boardSelect');
const kindEl = document.getElementById('clipKind');
const titleEl = document.getElementById('clipTitle');
const bodyEl = document.getElementById('clipBody');
const unsortedEl = document.getElementById('toUnsorted');
const statusEl = document.getElementById('status');

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = isError ? 'err' : '';
}

async function loadBoards() {
  const base = serverEl.value.trim().replace(/\/+$/, '');
  chrome.storage.local.set({ cwosServerUrl: base });
  boardEl.innerHTML = '<option value="">Loading…</option>';
  try {
    const res = await fetch(`${base}/v1/visual-boards`, { credentials: 'include' });
    if (!res.ok) throw new Error(`Sign in at ${base} first (HTTP ${res.status})`);
    const data = await res.json();
    const boards = data.boards || [];
    if (boards.length === 0) {
      boardEl.innerHTML = '<option value="">No Boards found — create one in Creative Work OS</option>';
      return;
    }
    boardEl.innerHTML = boards
      .map((b) => `<option value="${b.id}">${b.name.replace(/</g, '&lt;')}</option>`)
      .join('');
    setStatus(`Connected — ${boards.length} Board(s) available`);
  } catch (err) {
    boardEl.innerHTML = '<option value="">Unable to load Boards</option>';
    setStatus(err instanceof Error ? err.message : 'Connection failed', true);
  }
}

async function init() {
  const stored = await chrome.storage.local.get(['cwosServerUrl']);
  if (stored.cwosServerUrl) serverEl.value = stored.cwosServerUrl;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    titleEl.value = tab.title || '';
    bodyEl.value = tab.url || '';
    try {
      const [{ result: selection }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.getSelection()?.toString()?.trim() || ''
      });
      if (selection) {
        kindEl.value = 'note';
        bodyEl.value = `${selection}\n\nSource: ${tab.url || ''}`;
      }
    } catch {
      // Restricted browser page (e.g. chrome://)
    }
  }
  await loadBoards();
}

document.getElementById('refreshBtn').addEventListener('click', () => void loadBoards());

document.getElementById('clipBtn').addEventListener('click', async () => {
  const base = serverEl.value.trim().replace(/\/+$/, '');
  const boardId = boardEl.value;
  if (!boardId) {
    setStatus('Select a destination Board first.', true);
    return;
  }
  const kind = kindEl.value;
  const title = titleEl.value.trim();
  const content = bodyEl.value.trim();
  const inUnsorted = unsortedEl.checked;
  const payload =
    kind === 'link'
      ? { url: content, title: title || content, description: 'Clipped via Web Clipper' }
      : kind === 'image'
        ? { src: content, caption: title || 'Clipped image' }
        : { title: title || 'Web Clip', content };

  try {
    const res = await fetch(`${base}/v1/visual-boards/${encodeURIComponent(boardId)}/items`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, x: 140, y: 120, width: 280, inUnsorted, payload })
    });
    if (!res.ok) throw new Error(`Clip failed (HTTP ${res.status})`);
    setStatus(inUnsorted ? 'Saved to Board Unsorted tray!' : 'Placed directly on Board canvas!');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : 'Unable to save clip', true);
  }
});

void init();
