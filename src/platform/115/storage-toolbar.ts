import { ApplicationError } from '@/core/errors';

const findButton = (root: ParentNode, text: string): HTMLButtonElement | null => {
  for (const button of root.querySelectorAll('button')) {
    if (button.textContent.trim() === text) return button;
  }
  return null;
};

export interface SelectionToolbar {
  container: HTMLElement;
  toolbar: HTMLElement;
  overlay: HTMLElement;
}

// 挂在原站文件工具栏的左侧操作区，不依赖具体按钮是否已渲染。
export const findOfflineToolbar = (): HTMLElement | null => {
  if (!/^\/storage(?:\/(?:allfiles|netdisk))?\/?$/.test(location.pathname)) return null;
  return document.querySelector('[data-netdisk-toolbar] > :first-child');
};

export const findSelectionToolbar = (): SelectionToolbar | null => {
  const overlay = document
    .querySelector('.file-list-wrap')
    ?.closest('.sticky')
    ?.querySelector<HTMLElement>('.absolute.top-0.left-0.right-0');
  if (!overlay) return null;
  const container = findButton(overlay, '下载')?.parentElement;
  const toolbar = container?.parentElement;
  return container && toolbar ? { container, toolbar, overlay } : null;
};

export const mountSelectionActions = (
  { container, toolbar, overlay }: SelectionToolbar,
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
        next?.container === container &&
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

export const openOfficialOfflineDownload = (signal: AbortSignal): void => {
  signal.throwIfAborted();
  const button = findButton(document, '添加云下载');
  if (!button) throw new ApplicationError('打开离线下载', '未找到原站“添加云下载”入口');
  button.click();
};

export const findSettingsTarget = (): HTMLElement | null =>
  findButton(document, '帮助')?.parentElement ?? null;
