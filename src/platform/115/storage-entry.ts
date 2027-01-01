import { ApplicationError } from '@/core/errors';
import {
  isObject,
  requireIdentifier,
  requireNonNegativeInteger,
  requireString,
} from '@/core/validation';

export interface ShareContext {
  share_code: string;
  receive_code: string;
  user_id: string;
}

interface Entry {
  id: string;
  name: string;
}

interface FileEntry extends Entry {
  isDirectory: false;
  size: number;
}

export type StorageFile = FileEntry &
  ({ share?: undefined; pickCode: string } | { share: ShareContext });

export interface StorageDirectory extends Entry {
  isDirectory: true;
  share?: ShareContext;
}

export type StorageEntry = StorageFile | StorageDirectory;

export const readStorageEntry = (value: unknown, share?: ShareContext): StorageEntry => {
  const operation = '读取文件信息';
  if (!isObject(value)) {
    throw new ApplicationError(operation, '文件条目不是对象');
  }
  const isDirectory = value.type === 'folder' || value.file_type === 'folder' || !value.fid;
  const fields = {
    id: isDirectory ? value.cid : value.fid,
    name: value.n ?? value.name,
    pickCode: value.pc,
    size: value.s ?? value.size,
  };
  const entry = {
    id: requireIdentifier(fields, 'id', operation),
    name: requireString(fields, 'name', operation),
  };
  if (isDirectory) {
    return { ...entry, isDirectory: true, share };
  }
  const size = requireNonNegativeInteger(fields, 'size', operation);
  return share
    ? { ...entry, size, isDirectory: false, share }
    : {
        ...entry,
        size,
        isDirectory: false,
        pickCode: requireString(fields, 'pickCode', operation),
      };
};
