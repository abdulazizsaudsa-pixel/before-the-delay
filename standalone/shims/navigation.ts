'use client';
/** Hash-based replacement for next/navigation in the single-file build (#schedule ↔ /schedule/). */
import { useSyncExternalStore } from 'react';

export const toHash = (path: string) => path.replace(/^\/|\/$/g, '') || 'workspace';
export const toPath = (hash: string) => {
  const h = hash.replace(/^#/, '');
  return !h || h === 'workspace' || h === 'executive' ? '/' : `/${h}/`;
};
const sub = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
export function usePathname() {
  return useSyncExternalStore(sub, () => toPath(window.location.hash), () => '/');
}
export function navigate(path: string) {
  const h = toHash(path);
  if (window.location.hash.replace('#', '') !== h) window.location.hash = h;
  window.scrollTo(0, 0);
}
export function useRouter() {
  return { push: navigate, replace: navigate, back: () => history.back(), forward: () => history.forward(), refresh: () => {}, prefetch: () => {} };
}
