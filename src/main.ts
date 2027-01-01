import { setupSharePage } from '@/features/storage/setup-share-page';
import { setupVideoPlayer } from '@/features/player/setup-video-player';
import {
  applyStoragePageDefaults,
  redirectLegacyStoragePage,
} from '@/features/storage/storage-page-defaults';
import { setupStoragePage } from '@/features/storage/setup-storage-page';
import controlsCss from '@/features/storage/storage-page-controls.css?raw';
import sidebarCss from '@/platform/115/storage-sidebar.css?raw';
import adBlockCss from '@/features/ad-block/ad-block.css?raw';

type PageSetup = (signal: AbortSignal) => () => void;

const shareHost = location.hostname === '115cdn.com';

const resolvePage = (): PageSetup | null => {
  const { pathname } = window.location;
  if (shareHost) return /^\/s\/[^/]+\/?$/.test(pathname) ? setupSharePage : null;
  if (pathname.startsWith('/players/video/')) return setupVideoPlayer;
  if (pathname === '/storage' || pathname.startsWith('/storage/')) return setupStoragePage;
  return null;
};

const setupNavigation = (): void => {
  let setup: PageSetup | null = null;
  let active: { controller: AbortController; refresh: () => void } | undefined;
  let scheduled = false;

  const syncCurrentPage = (): void => {
    if (!shareHost && redirectLegacyStoragePage()) return;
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

// 直接注入原始样式，避免构建插件生成压缩的 CSS 注入脚本。
GM_addStyle(
  shareHost
    ? '.spotlight-ad-container { display: none !important; }'
    : [controlsCss, sidebarCss, adBlockCss].join('\n'),
);
setupNavigation();
