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
import {
  readStorageEntry,
  type ShareContext,
  type StorageDirectory,
  type StorageFile,
  type StorageEntry,
} from '@/platform/115/storage-entry';

export interface DownloadLink {
  name: string;
  url: URL;
}

const FOLDER_PAGE_SIZE = 1_000;

const checkResponse = (json: ReturnType<typeof parseObject>, operation: string) => {
  if (json.state !== true) {
    throw new ApplicationError(
      operation,
      optionalString(json, 'msg') || optionalString(json, 'error') || '115 返回失败状态',
    );
  }
  return json;
};

const folderUrl = ({ id, share }: StorageDirectory, offset: number): string => {
  if (!share) {
    return `https://webapi.115.com/files?aid=1&cid=${encodeURIComponent(id)}&show_dir=1&offset=${offset}&limit=${FOLDER_PAGE_SIZE}&format=json`;
  }
  const params = new URLSearchParams({
    share_code: share.share_code,
    receive_code: share.receive_code,
    cid: id,
    offset: String(offset),
    limit: '20',
    asc: '1',
    format: 'json',
  });
  return `https://115cdn.com/webapi/share/snap?${params}`;
};

export const listFolder = async (
  directory: StorageDirectory,
  signal: AbortSignal,
): Promise<StorageEntry[]> => {
  const { id: directoryId, share } = directory;
  const operation = '读取文件夹内容';
  const entries: StorageEntry[] = [];
  let count: number;

  do {
    const body = await requestText({
      operation,
      method: 'GET',
      signal,
      url: folderUrl(directory, entries.length),
    });
    const json = checkResponse(parseObject(body, operation), operation);
    if (!share) {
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
    }
    const data = share ? requireObject(json, 'data', operation) : json;
    count = requireNonNegativeInteger(data, 'count', operation);
    const page = requireArray(data, share ? 'list' : 'data', operation);
    if (page.length === 0 && entries.length < count) {
      throw new ApplicationError(operation, '目录分页提前结束');
    }
    for (const item of page) entries.push(readStorageEntry(item, share));
  } while (entries.length < count);

  return entries;
};

const getShareLink = async (
  entry: StorageFile & { share: ShareContext },
  signal: AbortSignal,
  userAgent: string,
): Promise<DownloadLink> => {
  const operation = '获取分享文件下载地址';
  const params = new URLSearchParams({ ...entry.share, dl: '1', file_id: entry.id });
  const request = async (url: URL) => {
    const body = await requestText({
      operation,
      method: 'GET',
      signal,
      url: url.href,
      headers: { 'User-Agent': userAgent },
    });
    return parseObject(body, operation);
  };
  let response = await request(new URL(`https://115cdn.com/webapi/share/downurl?${params}`));
  // 原站可能先返回二次查询地址，此时尚不能判断下载是否成功。
  if (isObject(response.data) && response.data.file_url_302) {
    const next = new URL(requireString(response.data, 'file_url_302', operation), location.origin);
    if (
      next.protocol !== 'https:' ||
      next.username ||
      next.password ||
      !/(^|\.)115(?:cdn)?\.com$/.test(next.hostname)
    ) {
      throw new ApplicationError(operation, '分享下载查询地址不属于 115 HTTPS 服务');
    }
    response = await request(next);
  }
  const data = requireObject(checkResponse(response, operation), 'data', operation);
  const url = requireObject(data, 'url', operation);
  return readLink(entry.name, requireString(url, 'url', operation));
};

export const getDownloadLink = async (
  entry: StorageFile,
  signal: AbortSignal,
  userAgent = navigator.userAgent,
): Promise<DownloadLink> => {
  if (entry.share) return getShareLink(entry, signal, userAgent);
  const operation = '获取文件下载地址';
  const { pickCode } = entry;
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
  const json = checkResponse(parseObject(body, operation), operation);
  const encrypted = requireString(json, 'data', operation);
  const decoded = parseObject(decodeDownloadResponse(encrypted, encoded.key), operation);
  const file = Object.values(decoded)[0];
  if (!isObject(file) || file.pick_code !== pickCode) {
    throw new ApplicationError(operation, '响应文件与请求不一致');
  }
  const urlObject = requireObject(file, 'url', operation);
  return readLink(
    requireString(file, 'file_name', operation),
    requireString(urlObject, 'url', operation),
  );
};

const readLink = (name: string, address: string): DownloadLink => {
  const url = new URL(address);
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) {
    throw new ApplicationError('获取文件下载地址', '下载地址必须是无内嵌凭据的 HTTP 或 HTTPS 链接');
  }
  return { name, url };
};
