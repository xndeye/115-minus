import { html, render } from 'lit';
import type { Minus115App } from '@/app/minus115-app';
import { errorMessage } from '@/core/errors';
import { downloadFileInBrowser } from '@/features/download/browser-download';
import { pushSelectedToAria2, pushSelectedToIdm } from '@/features/download/selected-downloads';
import { playExternally } from '@/features/player/external-playback';
import { getAria2Config, getSettings } from '@/features/settings/settings-store';
import {
  FILE_MENU_DOWNLOAD_SELECTOR,
  FILE_PLAYBACK_TARGET_SELECTOR,
  findFileFromDownloadAction,
  findFileItemDownloadButton,
  getFileFromDownloadAction,
  getSelectedFiles,
} from '@/platform/115/storage-selection';
import { openOfficialOfflineDownload } from '@/platform/115/storage-toolbar';
import type { TransferResult } from '@/features/download/file-batch';
import type { StorageEntry } from '@/platform/115/storage-entry';

const runButtonAction = async (
  button: HTMLButtonElement,
  app: Minus115App,
  signal: AbortSignal,
  action: () => Promise<void>,
): Promise<void> => {
  if (button.disabled || signal.aborted) return;
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    if (!signal.aborted) app.showNotification('error', errorMessage(error));
  } finally {
    button.disabled = false;
  }
};

export const createSettingsButton = (openSettings: () => void): HTMLButtonElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className =
    'w-full h-14 flex flex-col items-center justify-center rounded-lg text-[#6F8396] hover:bg-white hover:text-blue-600 cursor-pointer';
  render(
    html`
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="20"
        height="20"
        viewBox="0 0 20 20"
        class="w-5 h-5 min-[3008px]:w-10 min-[3008px]:h-10 mb-1 block"
        aria-hidden="true"
      >
        <g fill="none" fill-rule="evenodd">
          <path fill="#FFF" fill-opacity=".01" d="M0 0h20v20H0z" />
          <g
            transform="translate(.4 .4) scale(.8)"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.73v.52a2 2 0 0 1-1 1.73l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.73v-.52a2 2 0 0 1 1-1.73l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
            />
            <circle cx="12" cy="12" r="3.5" />
          </g>
        </g>
      </svg>
      <span class="text-xs leading-tight">115- 设置</span>
    `,
    button,
  );
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    openSettings();
  });
  button.id = 'minus115-settings';
  return button;
};

const createIcon = (classes: string): HTMLElement => {
  const icon = document.createElement('i');
  icon.className = classes;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
};

export const createOfflineButton = (app: Minus115App, signal: AbortSignal): HTMLButtonElement => {
  const button = document.createElement('button');
  button.id = 'minus115-offline';
  button.type = 'button';
  button.className =
    'flex items-center gap-1 px-3 h-8 text-sm rounded-[4px] transition-colors bg-[var(--color-theme)] text-white hover:brightness-95';
  const label = document.createElement('span');
  label.textContent = '离线下载';
  button.append(createIcon('icon-operate ifo-linktask'), label);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    void runButtonAction(button, app, signal, () => openOfficialOfflineDownload(signal));
  });
  return button;
};

const createMenuButton = (id: string, label: string): HTMLButtonElement => {
  const button = document.createElement('button');
  button.id = id;
  button.type = 'button';
  button.className =
    'w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2';
  button.textContent = label;
  return button;
};

const createTransferButton = (
  id: string,
  label: string,
  app: Minus115App,
  signal: AbortSignal,
  transfer: () => Promise<TransferResult>,
): HTMLButtonElement => {
  const button = createMenuButton(id, label);
  button.addEventListener('click', () =>
    runButtonAction(button, app, signal, async () => {
      button.textContent = '处理中…';
      try {
        const { succeeded, failed, firstError } = await transfer();
        if (signal.aborted) return;
        if (firstError) {
          app.showNotification(
            'error',
            `${label} 已成功 ${succeeded} 个，失败 ${failed} 个。${firstError}`,
          );
        } else {
          app.showNotification('success', `${label} 已处理 ${succeeded} 个文件`);
        }
      } finally {
        button.textContent = label;
      }
    }),
  );
  return button;
};

export const handleBrowserDownload = (
  button: HTMLButtonElement,
  app: Minus115App,
  signal: AbortSignal,
  readEntries: () => StorageEntry[],
): Promise<void> =>
  runButtonAction(button, app, signal, async () => {
    const entries = readEntries();
    const file = entries[0];
    if (!file) throw new Error('请选择需要下载的文件或文件夹');
    if (entries.length === 1 && !file.isDirectory) {
      await downloadFileInBrowser(file, signal);
    } else {
      app.openFileDownload(entries);
    }
  });

const SELECTION_BUTTON_CLASS =
  'flex items-center px-3 py-[5px] text-theme hover:bg-[#F7F9FA] transition-colors whitespace-nowrap flex-shrink-0';

export const createDownloadMenu = (
  app: Minus115App,
  signal: AbortSignal,
  readEntries: () => StorageEntry[],
): HTMLDivElement => {
  const getLinkButton = createMenuButton('minus115-get-link', '浏览器下载');
  getLinkButton.addEventListener('click', () =>
    handleBrowserDownload(getLinkButton, app, signal, readEntries),
  );
  const aria2Button = createTransferButton('minus115-aria2', '推送Aria2', app, signal, () =>
    pushSelectedToAria2(readEntries(), getAria2Config(), signal),
  );
  const idmButton = createTransferButton('minus115-idm', '推送IDM', app, signal, () =>
    pushSelectedToIdm(readEntries(), { clientId: getSettings().idmClientId }, signal),
  );

  const menuSurface = document.createElement('div');
  menuSurface.className = 'py-1 bg-white border border-gray-200 rounded-lg shadow-lg';
  menuSurface.append(getLinkButton, aria2Button, idmButton);
  return menuSurface;
};

const populateSelectionDownload = (
  wrapper: HTMLDivElement,
  app: Minus115App,
  signal: AbortSignal,
): void => {
  const separator = document.createElement('div');
  separator.className = 'absolute left-0 top-0 bg-[#E8E9EA]';
  separator.style.cssText = 'width: 1px; height: 100%';
  separator.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('button');
  trigger.id = 'minus115-download';
  trigger.type = 'button';
  trigger.className = SELECTION_BUTTON_CLASS;
  trigger.style.cssText = 'font-size: 14px; font-weight: 500';

  const iconSlot = document.createElement('span');
  iconSlot.className = 'flex items-center';
  iconSlot.style.marginRight = '5px';
  iconSlot.append(createIcon('icon-operate blue ifo-download'));
  const label = document.createElement('span');
  label.textContent = '直链';
  const arrow = document.createElement('img');
  arrow.alt = '';
  arrow.className = 'transition-transform';
  arrow.src = '/icons/file_operate/arrow_down.svg';
  arrow.style.cssText =
    'width: 16px; height: 16px; margin-left: 2px; filter: brightness(0) saturate(100%) invert(35%) sepia(93%) saturate(1752%) hue-rotate(207deg) brightness(101%) contrast(95%)';
  trigger.append(iconSlot, label, arrow);

  const menuSurface = createDownloadMenu(app, signal, getSelectedFiles);
  const menu = document.createElement('div');
  menu.className = 'absolute top-full left-0 pt-1 w-40 z-50';
  menu.hidden = true;
  menu.append(menuSurface);

  const setOpen = (open: boolean): void => {
    menu.hidden = !open;
    arrow.classList.toggle('rotate-180', open);
  };
  wrapper.addEventListener('mouseenter', () => setOpen(true));
  wrapper.addEventListener('mouseleave', () => setOpen(false));
  wrapper.addEventListener('focusin', () => setOpen(true));
  wrapper.addEventListener('focusout', (event) => {
    if (!wrapper.contains(event.relatedTarget as Node | null)) setOpen(false);
  });
  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    void handleBrowserDownload(trigger, app, signal, getSelectedFiles);
  });
  menu.addEventListener('click', () => setOpen(false));
  wrapper.append(separator, trigger, menu);
};

const createPlaybackButton = (
  placement: 'selection' | 'row' | 'menu',
  readEntries: () => readonly StorageEntry[],
  app: Minus115App,
  signal: AbortSignal,
): HTMLButtonElement => {
  const button = document.createElement('button');
  const label = document.createElement('span');
  const labelText = placement === 'selection' ? '外部播放' : '播放';
  button.type = 'button';
  button.title = labelText;
  if (placement === 'selection') {
    button.className = SELECTION_BUTTON_CLASS;
    button.style.cssText = 'font-size: 14px; font-weight: 500';
  } else if (placement === 'row') {
    button.className =
      'group/operation-button flex items-center [&>*+*]:ml-[3px] px-3 py-px text-xs transition-colors cursor-pointer hover:bg-[#F7F9FA] text-theme';
    button.append(createIcon('icon-operate blue ifo-video-play'));
  } else {
    button.className =
      'w-full text-left px-3 py-1 text-sm flex items-center space-x-3 cursor-pointer whitespace-nowrap text-gray-900 hover:bg-[#F7F9FA]';
    button.append(createIcon('icon-operate black ifo-video-play'));
  }
  label.textContent = labelText;
  button.append(label);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    void runButtonAction(button, app, signal, async () => {
      const files = readEntries().filter((entry) => !entry.isDirectory);
      const file = files[0];
      if (!file) throw new Error('请选择要播放的文件');
      if (files.length > 1) return app.openExternalPlayback(files);
      label.textContent = '获取中…';
      try {
        await playExternally(file, signal);
      } finally {
        label.textContent = labelText;
      }
    });
  });
  return button;
};

export const createSelectionActions = (
  app: Minus115App,
  signal: AbortSignal,
): { menu: HTMLDivElement; play: HTMLDivElement } => {
  const menu = document.createElement('div');
  menu.className = 'relative flex items-center';
  populateSelectionDownload(menu, app, signal);

  const play = document.createElement('div');
  play.className = 'relative flex items-center';
  const button = createPlaybackButton('selection', getSelectedFiles, app, signal);
  button.id = 'minus115-external-play';
  play.append(button);
  return { menu, play };
};

export const setupFileItemActions = (app: Minus115App, signal: AbortSignal): (() => void) => {
  document.addEventListener(
    'click',
    (event) => {
      const button = findFileItemDownloadButton(event.target);
      if (!button) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      void handleBrowserDownload(button, app, signal, () => [getFileFromDownloadAction(button)]);
    },
    { capture: true, signal },
  );

  const playbackItems = new Map<HTMLButtonElement, HTMLElement>();

  signal.addEventListener(
    'abort',
    () => {
      playbackItems.forEach((item) => item.remove());
      playbackItems.clear();
    },
    { once: true },
  );

  return (): void => {
    const targets = new Set<HTMLButtonElement>();
    document
      .querySelectorAll<HTMLButtonElement>(FILE_PLAYBACK_TARGET_SELECTOR)
      .forEach((download) => {
        const inMenu = download.matches(FILE_MENU_DOWNLOAD_SELECTOR);
        const anchor = inMenu ? download : download.parentElement;
        if (!anchor) return;
        try {
          const file = findFileFromDownloadAction(download);
          if (!file || file.isDirectory) return;
        } catch {
          return;
        }

        targets.add(download);
        const previous = playbackItems.get(download);
        if (previous && anchor.nextElementSibling === previous) return;
        previous?.remove();
        const playback = createPlaybackButton(
          inMenu ? 'menu' : 'row',
          () => [getFileFromDownloadAction(download)],
          app,
          signal,
        );
        let item: HTMLElement = playback;
        if (!inMenu) {
          item = document.createElement('div');
          item.className = 'relative flex items-center';
          item.append(playback);
        }
        anchor.after(item);
        playbackItems.set(download, item);
      });
    for (const [download, item] of playbackItems) {
      if (targets.has(download)) continue;
      item.remove();
      playbackItems.delete(download);
    }
  };
};
