import '@/app/minus115-app';
import {
  createDownloadMenu,
  handleBrowserDownload,
} from '@/features/storage/storage-page-controls';
import {
  getShareSelection,
  hasShareSelection,
  readShareRows,
} from '@/platform/115/share-selection';

const DOWNLOAD_SELECTOR =
  ':is(.share-page-header-right, .safe-area-bottom) button:has(svg.lucide-download)';

export const setupSharePage = (signal: AbortSignal): (() => void) => {
  const app = document.createElement('minus115-app');
  const menu = createDownloadMenu(app, signal, getShareSelection);
  menu.popover = 'auto';
  menu.style.cssText = 'margin:0;width:10rem';
  menu.addEventListener('click', () => menu.hidePopover());

  const refresh = (): void => {
    if (!app.isConnected) document.body.append(app);
    if (!menu.isConnected) document.body.append(menu);
  };
  refresh();

  const showMenu = (button: HTMLButtonElement): void => {
    if (button.disabled || !menu.isConnected) return;
    const rect = button.getBoundingClientRect();
    menu.showPopover();
    menu.style.left = Math.max(0, Math.min(rect.left, innerWidth - menu.offsetWidth)) + 'px';
    menu.style.top =
      (rect.bottom + menu.offsetHeight <= innerHeight
        ? rect.bottom
        : rect.top - menu.offsetHeight) + 'px';
  };

  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLButtonElement>(DOWNLOAD_SELECTOR);
      if (button && hasShareSelection()) showMenu(button);
      else if (menu.matches(':popover-open') && !menu.contains(event.target)) menu.hidePopover();
    },
    { signal },
  );
  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest<HTMLButtonElement>(
        `${DOWNLOAD_SELECTOR}, .file-list-item button[title="下载"]`,
      );
      if (!button || button.disabled) return;
      const row = button.closest('.file-list-item');
      if (!row && !hasShareSelection()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (
        !row &&
        (event.detail === 0 || (event instanceof PointerEvent && event.pointerType === 'touch'))
      ) {
        showMenu(button);
        return;
      }
      menu.hidePopover();
      void handleBrowserDownload(
        button,
        app,
        signal,
        row ? () => readShareRows([row]) : getShareSelection,
      );
    },
    { capture: true, signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      menu.remove();
      app.remove();
    },
    { once: true },
  );
  return refresh;
};
