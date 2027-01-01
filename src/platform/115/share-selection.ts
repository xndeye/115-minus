import { ApplicationError } from '@/core/errors';
import {
  isObject,
  optionalString,
  requireIdentifier,
  requireObject,
  requireString,
} from '@/core/validation';
import { findFiber } from '@/platform/115/react-fiber';
import { readStorageEntry, type StorageEntry } from '@/platform/115/storage-entry';

const SELECTED_ROW = '.file-list-item:has(.checkbox-area input[type="checkbox"]:checked)';

export const hasShareSelection = (): boolean => document.querySelector(SELECTED_ROW) !== null;

export const getShareSelection = (): StorageEntry[] =>
  readShareRows(Array.from(document.querySelectorAll(SELECTED_ROW)));

export const readShareRows = (rows: Element[]): StorageEntry[] => {
  const operation = '读取分享文件';
  if (!rows.length) return [];
  const fibers = rows.map(findFiber);
  const ids = fibers.map((fiber) => {
    const id = fiber?.key;
    if (!id) throw new ApplicationError(operation, '无法读取分享文件标识');
    return id;
  });
  let fiber = fibers[0] ?? null;
  while (fiber && !fiber.memoizedProps?.share_code) fiber = fiber.return;
  const props = fiber?.memoizedProps;
  if (!props) throw new ApplicationError(operation, '无法获取分享信息');
  const user = requireObject(requireObject(props, 'data', operation), 'userinfo', operation);
  const share = {
    share_code: requireString(props, 'share_code', operation),
    receive_code: optionalString(props, 'receive_code'),
    user_id: requireIdentifier(user, 'user_id', operation),
  };
  // props.data.list 只包含根目录，当前目录列表保存在组件状态中。
  for (let hook = fiber?.memoizedState; hook; hook = hook.next) {
    const list = hook.memoizedState;
    if (!Array.isArray(list)) continue;
    const items = new Map<string, unknown>();
    for (const item of list) {
      if (!isObject(item) || typeof item.n !== 'string') continue;
      const id = item.fid || item.cid;
      if (typeof id === 'string' || typeof id === 'number') items.set(String(id), item);
    }
    if (ids.every((id) => items.has(id))) {
      return ids.map((id) => readStorageEntry(items.get(id), share));
    }
  }
  throw new ApplicationError(operation, '无法获取当前分享目录');
};
