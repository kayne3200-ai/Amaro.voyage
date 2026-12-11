const STORAGE_PREFIX = 'amaro_favorites_v1_';
const FAVORITES_EVENT = 'amaro:favorites-updated';

function getStorageKey(uid?: string | null): string {
  const clean = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `${STORAGE_PREFIX}${clean}`;
}

export function loadFavoriteIds(uid?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function saveFavoriteIds(ids: string[], uid?: string | null): string[] {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0)));
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(unique));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(FAVORITES_EVENT, { detail: { uid: uid || 'guest', ids: unique } }));
    }
  } catch {
    // ignore quota errors
  }
  return unique;
}

export function toggleFavoriteId(serviceId: string, uid?: string | null): { ids: string[]; isFavorite: boolean } {
  const current = loadFavoriteIds(uid);
  const exists = current.includes(serviceId);
  const next = exists ? current.filter((id) => id !== serviceId) : [...current, serviceId];
  const saved = saveFavoriteIds(next, uid);
  return { ids: saved, isFavorite: !exists };
}

export function subscribeFavorites(uid: string | null | undefined, onChange: (ids: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const targetUid = uid || 'guest';
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ uid?: string; ids?: string[] }>).detail;
    if (!detail || detail.uid === targetUid) {
      onChange(Array.isArray(detail?.ids) ? detail.ids : loadFavoriteIds(uid));
    }
  };
  window.addEventListener(FAVORITES_EVENT, handler);
  return () => window.removeEventListener(FAVORITES_EVENT, handler);
}
