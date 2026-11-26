/**
 * Lightweight site-wide persistent Compare Basket store (localStorage + CustomEvent).
 * Syncs across Home, Explore, Dossiers, Pivot Finder, and Comparator without external state libs.
 */

const STORAGE_KEY = 'cp_india_compare_v1';
const EVENT_NAME = 'cp-compare-change';
const MAX_COMPARE = 3;

export function getCompareSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string').slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

function writeCompareSlugs(slugs: string[]): string[] {
  const unique = Array.from(new Set(slugs)).slice(0, MAX_COMPARE);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { slugs: unique } }));
  }
  return unique;
}

export function toggleCompareSlug(slug: string): string[] {
  const current = getCompareSlugs();
  if (current.includes(slug)) {
    return writeCompareSlugs(current.filter((s) => s !== slug));
  }
  if (current.length >= MAX_COMPARE) {
    return writeCompareSlugs([...current.slice(1), slug]);
  }
  return writeCompareSlugs([...current, slug]);
}

export function removeCompareSlug(slug: string): string[] {
  return writeCompareSlugs(getCompareSlugs().filter((s) => s !== slug));
}

export function setCompareSlugs(slugs: string[]): string[] {
  return writeCompareSlugs(slugs);
}

export function clearCompareSlugs(): string[] {
  return writeCompareSlugs([]);
}

export function subscribeCompare(callback: (slugs: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ slugs: string[] }>).detail;
    callback(detail?.slugs ?? getCompareSlugs());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback(getCompareSlugs());
  };
  window.addEventListener(EVENT_NAME, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
