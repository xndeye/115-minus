import { setupVideoPlayer } from '@/features/player/setup-video-player';
import {
  applyStoragePageDefaults,
  redirectLegacyStoragePage,
} from '@/features/storage/storage-page-defaults';
import { setupStoragePage } from '@/features/storage/setup-storage-page';
import '@/features/ad-block/ad-block.css';

type PageSetup = (signal: AbortSignal) => () => void;

const resolvePage = (): PageSetup | null => {
  const { pathname } = window.location;
  if (pathname.startsWith('/players/video/')) return setupVideoPlayer;
  if (pathname === '/storage' || pathname.startsWith('/storage/')) return setupStoragePage;
  return null;
};

const setupNavigation = (): void => {
  let setup: PageSetup | null = null;
  let active: { controller: AbortController; refresh: () => void } | undefined;
  let scheduled = false;

  const syncCurrentPage = (): void => {
    if (redirectLegacyStoragePage()) return;
    const next = resolvePage();
    if (setup !== next) {
      active?.controller.abort();
      active = undefined;
      setup = next;
      // 在 document-start 就写入偏好，不等原站渲染。
      if (setup === setupStoragePage) applyStoragePageDefaults();
    }
    if (!setup || !document.body) return;
    if (active) return active.refresh();
    const controller = new AbortController();
    active = { controller, refresh: setup(controller.signal) };
  };

  const scheduleSync = (): void => {
    if (scheduled) {
      return;
    }
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      syncCurrentPage();
    });
  };

  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method];
    window.history[method] = function (...args: Parameters<History[typeof method]>): void {
      original.apply(this, args);
      scheduleSync();
    };
  }
  window.addEventListener('popstate', scheduleSync);
  syncCurrentPage();
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', syncCurrentPage, { once: true });
  }
};

setupNavigation();
