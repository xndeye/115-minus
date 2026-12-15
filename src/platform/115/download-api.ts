import { ApplicationError } from '@/core/errors';
import { requestText } from '@/core/http';
import {
  isObject,
  optionalString,
  parseObject,
  requireArray,
  requireIdentifier,
  requireNonNegativeInteger,
  requireObject,
  requireString,
} from '@/core/validation';
import { decodeDownloadResponse, encodeDownloadRequest } from '@/platform/115/download-codec';
import { readStorageEntry, type StorageEntry } from '@/platform/115/storage-entry';

export interface DownloadLink {
  name: string;
  url: string;
}

const FOLDER_PAGE_SIZE = 1_000;

const parseResponse = (body: string, operation: string) => {
  const json = parseObject(body, operation);
  if (json.state !== true) {
    throw new ApplicationError(
      operation,
      optionalString(json, 'msg') || optionalString(json, 'error') || '115 返回失败状态',
    );
  }
  return json;
};

export const listFolder = async (
  directoryId: string,
  signal: AbortSignal,
): Promise<StorageEntry[]> => {
  const operation = '读取文件夹内容';
  const entries: StorageEntry[] = [];
  let count: number;

  do {
    const body = await requestText({
      operation,
      method: 'GET',
      signal,
      url: `https://webapi.115.com/files?aid=1&cid=${encodeURIComponent(directoryId)}&show_dir=1&offset=${entries.length}&limit=${FOLDER_PAGE_SIZE}&format=json`,
    });
    const json = parseResponse(body, operation);
    const folder = requireArray(json, 'path', operation).at(-1);
    const actualId =
      folder === undefined
        ? '0'
        : isObject(folder)
          ? requireIdentifier(folder, 'cid', operation)
          : null;
    if (actualId !== directoryId) {
      throw new ApplicationError(operation, '返回目录与所选目录不一致');
    }

    count = requireNonNegativeInteger(json, 'count', operation);
    const page = requireArray(json, 'data', operation);
    if (page.length === 0 && entries.length < count) {
      throw new ApplicationError(operation, '目录分页提前结束');
    }
    for (const item of page) entries.push(readStorageEntry(item));
  } while (entries.length < count);

  return entries;
};

export const getDownloadLink = async (
  pickCode: string,
  signal: AbortSignal,
  userAgent = navigator.userAgent,
): Promise<DownloadLink> => {
  const operation = '获取文件下载地址';
  const timestamp = Math.floor(Date.now() / 1000);
  const encoded = encodeDownloadRequest(pickCode, timestamp);
  const body = await requestText({
    operation,
    method: 'POST',
    signal,
    url: `https://proapi.115.com/app/chrome/downurl?t=${timestamp}`,
    data: `data=${encodeURIComponent(encoded.data)}`,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent,
    },
  });
  const json = parseResponse(body, operation);
  const encrypted = requireString(json, 'data', operation);
  const decoded = parseObject(decodeDownloadResponse(encrypted, encoded.key), operation);
  const file = Object.values(decoded)[0];
  if (!isObject(file) || file.pick_code !== pickCode) {
    throw new ApplicationError(operation, '响应文件与请求不一致');
  }
  const urlObject = requireObject(file, 'url', operation);
  const url = new URL(requireString(urlObject, 'url', operation));
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) {
    throw new ApplicationError(operation, '下载地址必须是无内嵌凭据的 HTTP 或 HTTPS 链接');
  }
  return { name: requireString(file, 'file_name', operation), url: url.href };
};
