import { ApplicationError } from '@/core/errors';
import { findFiber, type ReactFiber } from '@/platform/115/react-fiber';
import { readStorageEntry, type StorageEntry } from '@/platform/115/storage-entry';

export const FILE_CHECKBOX_SELECTOR = '.file-list-wrap .checkbox-area input[type="checkbox"]';
const FILE_ITEM_DOWNLOAD_SELECTOR = '.file-list-item [data-menu-action="download"] > button';
export const FILE_MENU_DOWNLOAD_SELECTOR = 'button[data-menu-action="download"]';
export const FILE_PLAYBACK_TARGET_SELECTOR = `${FILE_ITEM_DOWNLOAD_SELECTOR}, ${FILE_MENU_DOWNLOAD_SELECTOR}`;
const SELECTED_FILE_SELECTOR = `${FILE_CHECKBOX_SELECTOR}:checked`;

const findPageFileProps = (element: Element): ReactFiber['memoizedProps'] => {
  let fiber = findFiber(element) ?? null;
  while (fiber && !fiber.memoizedProps?.file) {
    fiber = fiber.return;
  }
  return fiber?.memoizedProps;
};

const readPageFile = (checkbox: HTMLInputElement): StorageEntry => {
  const props = findPageFileProps(checkbox);
  if (!props) {
    throw new ApplicationError('读取文件信息', '115 页面组件结构已变化，无法获取文件信息');
  }
  return readStorageEntry(props.file);
};

export const getSelectedFiles = (): StorageEntry[] =>
  Array.from(document.querySelectorAll<HTMLInputElement>(SELECTED_FILE_SELECTOR), readPageFile);

export const findFileItemDownloadButton = (
  target: EventTarget | null,
): HTMLButtonElement | null => {
  return target instanceof Element
    ? target.closest<HTMLButtonElement>(FILE_ITEM_DOWNLOAD_SELECTOR)
    : null;
};

export const findFileFromDownloadAction = (target: Element): StorageEntry | null => {
  const props = findPageFileProps(target);
  if (!props) return null;
  const targets = props.target_files;
  if (Array.isArray(targets)) {
    return targets.length === 1 ? readStorageEntry(targets[0]) : null;
  }
  return target.closest('.file-list-item') ? readStorageEntry(props.file) : null;
};

export const getFileFromDownloadAction = (target: Element): StorageEntry => {
  const entry = findFileFromDownloadAction(target);
  if (!entry) {
    throw new ApplicationError('读取列表项文件', '无法读取当前操作对应的单个文件或文件夹');
  }
  return entry;
};

export const hasSelectedFiles = (): boolean =>
  document.querySelector(SELECTED_FILE_SELECTOR) !== null;
