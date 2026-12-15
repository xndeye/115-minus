import { ApplicationError } from '@/core/errors';

const findButton = (root: ParentNode, text: string): HTMLButtonElement | null => {
  for (const button of root.querySelectorAll('button')) {
    if (button.textContent.trim() === text) return button;
  }
  return null;
};

interface UploadControl {
  button: HTMLButtonElement;
  anchor: HTMLElement;
}

export interface SelectionToolbar {
  menuTemplate: HTMLButtonElement;
  button: HTMLButtonElement;
  container: HTMLElement;
  toolbar: HTMLElement;
  overlay: HTMLElement;
}

export const findUploadControl = (): UploadControl | null => {
  const trigger = document.querySelector<HTMLButtonElement>(
    'button[data-netdisk-upload-trigger="true"]',
  );
  if (trigger) {
    const group = trigger.parentElement;
    // 独立下拉容器旁边插入；按钮直接位于原站 flex 工具栏时，紧邻按钮插入。
    const anchor = group?.matches('.relative:not(.flex):not(.inline-flex)') ? group : trigger;
    return { button: trigger, anchor };
  }
  const inputs = document.querySelectorAll('input[type="file"][multiple]:not([webkitdirectory])');
  for (const input of inputs) {
    const controls = input.parentElement;
    if (!controls?.querySelector(':scope > input[type="file"][webkitdirectory]')) continue;
    const button = controls.querySelector<HTMLButtonElement>(':scope > button');
    if (button) return { button, anchor: controls };
  }
  return null;
};

const waitForButton = (
  text: string,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<HTMLButtonElement> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const cleanup = (): void => {
      observer.disconnect();
      window.clearTimeout(timeoutId);
      signal.removeEventListener('abort', abort);
    };
    const check = (): void => {
      const button = findButton(document, text);
      if (button) {
        cleanup();
        resolve(button);
      }
    };
    const abort = (): void => {
      cleanup();
      reject(signal.reason);
    };
    const observer = new MutationObserver(check);
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new ApplicationError('打开离线下载', `等待官方“${text}”入口超时`));
    }, timeoutMs);
    observer.observe(document.body, { childList: true, subtree: true });
    signal.addEventListener('abort', abort, { once: true });
    check();
  });

export const findSelectionToolbar = (): SelectionToolbar | null => {
  const overlay = document
    .querySelector('.file-list-wrap')
    ?.closest('.sticky')
    ?.querySelector<HTMLElement>('.absolute.top-0.left-0.right-0');
  if (!overlay) return null;
  const button = findButton(overlay, '下载');
  const container = button?.parentElement;
  const toolbar = container?.parentElement;
  if (!button || !container || !toolbar) return null;
  const menuTemplate = findButton(toolbar, '标签') ?? button;
  return { button, container, toolbar, overlay, menuTemplate };
};

export const mountSelectionActions = (
  { button, container, toolbar, overlay, menuTemplate }: SelectionToolbar,
  downloadMenu: HTMLElement,
  externalPlay: HTMLElement,
) => {
  const display = container.style.display;
  const priority = container.style.getPropertyPriority('display');
  const clipped = toolbar.classList.contains('overflow-hidden');
  const raised = overlay.classList.contains('z-10');
  // 保留 React 管理的节点，只隐藏原入口并插入脚本菜单。
  container.style.setProperty('display', 'none', 'important');
  toolbar.classList.remove('overflow-hidden');
  if (raised) overlay.classList.replace('z-10', 'z-50');
  container.after(downloadMenu, externalPlay);
  return {
    matches(next: SelectionToolbar | null): boolean {
      return (
        next?.button === button &&
        next.menuTemplate === menuTemplate &&
        next.container === container &&
        next.toolbar === toolbar &&
        next.overlay === overlay &&
        container.nextElementSibling === downloadMenu &&
        downloadMenu.nextElementSibling === externalPlay
      );
    },
    unmount(): void {
      downloadMenu.remove();
      externalPlay.remove();
      container.style.setProperty('display', display, priority);
      if (clipped) toolbar.classList.add('overflow-hidden');
      if (raised) overlay.classList.replace('z-50', 'z-10');
    },
  };
};

export const openOfficialOfflineDownload = async (signal: AbortSignal): Promise<void> => {
  signal.throwIfAborted();
  const uploadButton = findUploadControl()?.button;
  if (!uploadButton) {
    throw new ApplicationError('打开离线下载', '未找到主页面“上传”按钮');
  }

  uploadButton.dispatchEvent(
    new MouseEvent('mouseover', {
      bubbles: true,
      cancelable: true,
    }),
  );
  const menuButton = await waitForButton('添加云下载', 1_000, signal);
  signal.throwIfAborted();
  menuButton.click();
};

export const findSettingsTarget = (): HTMLElement | null =>
  findButton(document, '帮助')?.parentElement ?? null;
