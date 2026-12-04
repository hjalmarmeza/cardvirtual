/* ==========================================================================
   LocalStorage Saved Postcards Manager — Nochebuena Studio
   ========================================================================== */

const STORAGE_KEY = 'nochebuena_studio_saved_v1';

export function listSavedCards() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persist(cards) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
    return true;
  } catch {
    return false;
  }
}

export function saveCardSnapshot(state) {
  const cards = listSavedCards();
  // Avoid exceeding localStorage quota with multi-MB original photos; keep lightweight metadata or small photo
  const safeState = { ...state };
  if (safeState.photoDataUrl && safeState.photoDataUrl.length > 450_000) {
    safeState.photoDataUrl = null;
    safeState.photoName = '';
  }

  const entry = {
    id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    savedAt: new Date().toISOString(),
    label: (state.recipient || state.title || 'Postal sin título').trim(),
    state: safeState,
  };

  cards.unshift(entry);
  const trimmed = cards.slice(0, 24);
  const ok = persist(trimmed);
  return { ok, entry, omittedLargePhoto: Boolean(state.photoDataUrl && !safeState.photoDataUrl) };
}

export function deleteSavedCard(id) {
  const cards = listSavedCards().filter((item) => item.id !== id);
  persist(cards);
  return cards;
}

export function duplicateSavedCard(id) {
  const cards = listSavedCards();
  const found = cards.find((item) => item.id === id);
  if (!found) return null;
  const copy = {
    ...found,
    id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    savedAt: new Date().toISOString(),
    label: `${found.label} (copia)`,
    state: { ...found.state },
  };
  cards.unshift(copy);
  persist(cards.slice(0, 24));
  return copy;
}
