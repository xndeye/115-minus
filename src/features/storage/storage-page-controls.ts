import { html, render } from 'lit';
import { errorMessage } from '@/core/errors';
import { downloadFileInBrowser } from '@/features/download/browser-download';
import {
  pushSelectedToAria2,
  pushSelectedToIdm,
  type TransferResult,
} from '@/features/download/selected-downloads';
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
import type { NotificationKind } from '@/ui/notifications';
import type { StorageEntry, StorageFile } from '@/platform/115/storage-entry';

export interface StoragePageActions {
  openFileDownload(selected: readonly StorageEntry[]): void;
  openExternalPlayback(selected: readonly StorageFile[]): void;
  openSettings(): void;
  showNotification(kind: NotificationKind, message: string): void;
}

export const createSettingsButton = (app: StoragePageActions): HTMLButtonElement => {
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
  button.addEventListener('click', () => app.openSettings());
  button.id = 'minus115-settings';
  return button;
};

const findToolbarButtonTemplate = (target: HTMLElement): HTMLButtonElement | null => {
  for (const item of Array.from(target.children).reverse()) {
    const button =
      item instanceof HTMLButtonElement
        ? item
        : item.querySelector<HTMLButtonElement>(':scope > button');
    if (button && !button.id.startsWith('minus115-')) {
      return button;
    }
  }
  return null;
};

export const createOfflineButton = (
  target: HTMLElement,
  app: StoragePageActions,
  signal: AbortSignal,
): HTMLButtonElement => {
  const source = findToolbarButtonTemplate(target);
  if (!source) {
    throw new Error('115- 创建离线下载按钮失败：控制栏中没有模板按钮');
  }

  const button = source.cloneNode(true) as HTMLButtonElement;
  const label = document.createElement('span');
  const icon = document.createElement('i');
  icon.className = 'icon-operate black ifo-linktask';
  label.textContent = '离线下载';
  button.replaceChildren(icon, label);
  button.disabled = false;
  button.removeAttribute('aria-expanded');
  button.removeAttribute('aria-haspopup');
  button.removeAttribute('aria-label');
  button.removeAttribute('title');
  button.id = 'minus115-offline';
  button.type = 'button';
  button.addEventListener('click', () => {
    if (button.disabled) {
      return;
    }
    button.disabled = true;
    void openOfficialOfflineDownload(signal)
      .catch((error: unknown) => {
        if (signal.aborted) return;
        console.error('115- 打开官方离线下载弹窗失败', { error });
        app.showNotification('error', errorMessage(error));
      })
      .finally(() => {
        button.disabled = false;
      });
  });
  return button;
};

const bindTransferAction = (
  button: HTMLButtonElement,
  app: StoragePageActions,
  labelText: string,
  action: (files: StorageEntry[]) => Promise<TransferResult>,
  signal: AbortSignal,
): void => {
  const label = button.querySelector<HTMLSpanElement>(':scope > span');
  if (!label) {
    throw new Error(`115- 绑定“${labelText}”失败：按钮缺少文字节点`);
  }
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    label.textContent = '处理中…';
    try {
      const result = await action(getSelectedFiles());
      if (signal.aborted) return;
      const failure = result.failed[0];
      if (failure) {
        app.showNotification(
          'error',
          `${labelText} 已成功 ${result.succeeded} 个，失败 ${result.failed.length} 个。${failure.file.name}：${failure.message}`,
        );
      } else {
        app.showNotification('success', `${labelText} 已处理 ${result.succeeded} 个文件`);
      }
    } catch (error) {
      if (!signal.aborted) app.showNotification('error', errorMessage(error));
    } finally {
      button.disabled = false;
      label.textContent = labelText;
    }
  });
};

const createMenuButton = (id: string, labelText: string): HTMLButtonElement => {
  const button = document.createElement('button');
  button.id = id;
  button.type = 'button';
  button.className =
    'w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2';
  const label = document.createElement('span');
  label.textContent = labelText;
  button.append(label);
  return button;
};

const runBrowserDownload = (
  button: HTMLButtonElement,
  pickCode: string,
  app: StoragePageActions,
  signal: AbortSignal,
): void => {
  if (button.disabled) {
    return;
  }
  button.disabled = true;
  void downloadFileInBrowser(pickCode, signal)
    .catch((error: unknown) => {
      if (signal.aborted) return;
      console.error('115- 浏览器下载失败', { error });
      app.showNotification('error', errorMessage(error));
    })
    .finally(() => {
      button.disabled = false;
    });
};

const handleSelectedBrowserDownload = (
  button: HTMLButtonElement,
  app: StoragePageActions,
  signal: AbortSignal,
): void => {
  try {
    const selected = getSelectedFiles();
    const file = selected[0];
    if (selected.length === 1 && file && !file.isDirectory) {
      runBrowserDownload(button, file.pickCode, app, signal);
      return;
    }
    if (selected.length === 0) throw new Error('请选择需要下载的文件或文件夹');
    app.openFileDownload(selected);
  } catch (error) {
    console.error('115- 读取选中文件失败', { error });
    app.showNotification('error', errorMessage(error));
  }
};

export const createSelectionDownload = (
  template: HTMLButtonElement,
  app: StoragePageActions,
  signal: AbortSignal,
): HTMLDivElement => {
  const wrapper = document.createElement('div');
  wrapper.className = template.parentElement?.className || 'relative';

  const trigger = template.cloneNode(true) as HTMLButtonElement;
  trigger.id = 'minus115-download';
  trigger.type = 'button';
  trigger.disabled = false;
  trigger.removeAttribute('aria-label');
  trigger.removeAttribute('title');
  trigger.classList.add('gap-1');
  const icon = trigger.querySelector<HTMLElement>(':scope > i');
  if (icon) {
    icon.className = 'icon-operate ifo-download';
  }
  const labels = Array.from(trigger.querySelectorAll<HTMLSpanElement>(':scope > span'));
  const label = labels.at(-1);
  if (!label) {
    throw new Error('115- 创建直链按钮失败：模板按钮缺少文字节点');
  }
  label.textContent = '直链';
  const arrow =
    trigger.querySelector<HTMLImageElement>(':scope > img') ?? document.createElement('img');
  arrow.alt = '';
  arrow.width = 12;
  arrow.height = 12;
  arrow.className = 'transition-transform';
  arrow.src = '/arrow_down_small.svg';
  trigger.append(arrow);

  const getLinkButton = createMenuButton('minus115-get-link', '浏览器下载');
  getLinkButton.addEventListener('click', () =>
    handleSelectedBrowserDownload(getLinkButton, app, signal),
  );
  const aria2Button = createMenuButton('minus115-aria2', '推送Aria2');
  bindTransferAction(
    aria2Button,
    app,
    '推送Aria2',
    (files) => pushSelectedToAria2(files, getAria2Config(), signal),
    signal,
  );
  const idmButton = createMenuButton('minus115-idm', '推送IDM');
  bindTransferAction(
    idmButton,
    app,
    '推送IDM',
    (files) => pushSelectedToIdm(files, { clientId: getSettings().idmClientId }, signal),
    signal,
  );

  const menuSurface = document.createElement('div');
  menuSurface.className = 'py-1 bg-white border border-gray-200 rounded-lg shadow-lg';
  menuSurface.append(getLinkButton, aria2Button, idmButton);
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
  trigger.addEventListener('click', () => handleSelectedBrowserDownload(trigger, app, signal));
  menu.addEventListener('click', () => setOpen(false));
  wrapper.append(trigger, menu);
  return wrapper;
};

const createPlaybackButton = (
  template: HTMLButtonElement,
  readEntries: () => readonly StorageEntry[],
  app: StoragePageActions,
  signal: AbortSignal,
  labelText = '外部播放',
): HTMLButtonElement => {
  const button = document.createElement('button');
  const label = document.createElement('span');
  button.type = 'button';
  button.className = template.className;
  button.title = labelText;
  label.textContent = labelText;
  button.append(label);
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    if (button.disabled) return;
    try {
      const files = readEntries().filter((entry) => !entry.isDirectory);
      const file = files[0];
      if (!file) throw new Error('请选择要播放的文件');
      if (files.length > 1) {
        app.openExternalPlayback(files);
        return;
      }
      button.disabled = true;
      label.textContent = '获取中…';
      await playExternally(file.pickCode, signal);
    } catch (error) {
      if (!signal.aborted) app.showNotification('error', errorMessage(error));
    } finally {
      button.disabled = false;
      label.textContent = labelText;
    }
  });
  return button;
};

export const createExternalPlayButton = (
  template: HTMLButtonElement,
  app: StoragePageActions,
  signal: AbortSignal,
): HTMLDivElement => {
  const wrapper = document.createElement('div');
  wrapper.className = template.parentElement?.className || 'relative';
  const button = createPlaybackButton(template, getSelectedFiles, app, signal);
  button.id = 'minus115-external-play';
  wrapper.append(button);
  return wrapper;
};

export const setupFileItemActions = (
  app: StoragePageActions,
  signal: AbortSignal,
): (() => void) => {
  document.addEventListener(
    'click',
    (event) => {
      const button = findFileItemDownloadButton(event.target);
      if (!button) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (button.disabled) {
        return;
      }

      try {
        const file = getFileFromDownloadAction(button);
        if (file.isDirectory) app.openFileDownload([file]);
        else runBrowserDownload(button, file.pickCode, app, signal);
      } catch (error) {
        console.error('115- 读取列表项文件失败', { error });
        app.showNotification('error', errorMessage(error));
        return;
      }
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
          download,
          () => [getFileFromDownloadAction(download)],
          app,
          signal,
          '播放',
        );
        let item: HTMLElement = playback;
        if (!inMenu) {
          item = document.createElement('div');
          item.className = anchor.className;
          playback.classList.remove('rounded-l');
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
