import { ApplicationError } from '@/core/errors';
import { readStorageEntry, type StorageEntry } from '@/platform/115/storage-entry';

export const FILE_CHECKBOX_SELECTOR = '.file-list-wrap .checkbox-area input[type="checkbox"]';
const FILE_ITEM_DOWNLOAD_SELECTOR = '.file-list-item [data-menu-action="download"] > button';
export const FILE_MENU_DOWNLOAD_SELECTOR = 'button[data-menu-action="download"]';
export const FILE_PLAYBACK_TARGET_SELECTOR = `${FILE_ITEM_DOWNLOAD_SELECTOR}, ${FILE_MENU_DOWNLOAD_SELECTOR}`;
const SELECTED_FILE_SELECTOR = `${FILE_CHECKBOX_SELECTOR}:checked`;

interface ReactFiber {
  memoizedProps?: {
    file?: unknown;
    target_files?: unknown;
  };
  return: ReactFiber | null;
  alternate?: ReactFiber | null;
}

const isFiber = (value: unknown): value is ReactFiber =>
  typeof value === 'object' && value !== null && 'return' in value;

const findPageFileProps = (element: Element): ReactFiber['memoizedProps'] => {
  const key = Object.keys(element).find((item) => item.startsWith('__reactFiber$'));
  if (!key) return;
  const value: unknown = Reflect.get(element, key);
  if (!isFiber(value)) return;
  const props: unknown = Reflect.get(element, key.replace('__reactFiber$', '__reactProps$'));
  const { alternate } = value;
  let fiber: ReactFiber | null = props && alternate?.memoizedProps === props ? alternate : value;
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
  const button =
    target instanceof Element
      ? target.closest<HTMLButtonElement>(FILE_ITEM_DOWNLOAD_SELECTOR)
      : null;
  return button instanceof HTMLButtonElement ? button : null;
};

export const findFileFromDownloadAction = (target: Element): StorageEntry | null => {
  const props = findPageFileProps(target);
  if (!props) return null;
  const targets = props.target_files;
  if (Array.isArray(targets)) {
    return targets.length === 1 ? readStorageEntry(targets[0]) : null;
  }
  const entry = readStorageEntry(props.file);
  const row = target.closest<HTMLElement>('.file-list-item[data-file-id]');
  return row?.dataset.fileId === entry.id ? entry : null;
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
