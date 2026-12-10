import { ApplicationError, errorMessage } from '@/core/errors';
import { startBrowserDownload } from '@/features/download/browser-download';
import { getDownloadLink, listFolder, type DownloadLink } from '@/platform/115/download-api';
import type { StorageEntry, StorageFile } from '@/platform/115/storage-entry';
import { addAria2Uri, validateAria2RpcUrl, type Aria2Config } from '@/platform/aria2';
import { addIdmDownload, validateIdmClientId, type IdmConfig } from '@/platform/idm';

interface TransferFailure {
  file: StorageFile;
  message: string;
}

export interface TransferResult {
  succeeded: number;
  failed: TransferFailure[];
}

const CONCURRENCY = 4;

const collectFiles = async (
  selected: readonly StorageEntry[],
  signal: AbortSignal,
): Promise<StorageFile[]> => {
  const files = new Map<string, StorageFile>();
  const directories: string[] = [];
  const seen = new Set<string>();
  const collect = (entry: StorageEntry): void => {
    if (!entry.isDirectory) {
      files.set(entry.pickCode, entry);
    } else if (!seen.has(entry.id)) {
      seen.add(entry.id);
      directories.push(entry.id);
    }
  };

  selected.forEach(collect);
  for (let offset = 0; offset < directories.length; ) {
    const batch = directories.slice(offset, offset + CONCURRENCY);
    const pages = await Promise.all(batch.map((id) => listFolder(id, signal)));
    offset += batch.length;
    for (const page of pages) page.forEach(collect);
  }
  return [...files.values()];
};

const processSelected = async (
  selected: readonly StorageEntry[],
  submit: (link: DownloadLink, file: StorageFile) => void | Promise<void>,
  signal: AbortSignal,
): Promise<TransferResult> => {
  if (selected.length === 0) throw new ApplicationError('批量下载', '请选择文件或文件夹');

  const files = await collectFiles(selected, signal);
  const failed: TransferFailure[] = [];
  for (let offset = 0; offset < files.length; offset += CONCURRENCY) {
    const batch = files.slice(offset, offset + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async (file) => {
        const link = await getDownloadLink(file.pickCode, signal);
        signal.throwIfAborted();
        return submit(link, file);
      }),
    );
    signal.throwIfAborted();
    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected') {
        failed.push({ file: batch[index]!, message: errorMessage(result.reason) });
      }
    }
  }
  return { succeeded: files.length - failed.length, failed };
};

export const downloadSelectedInBrowser = (
  selected: readonly StorageEntry[],
  signal: AbortSignal,
): Promise<TransferResult> =>
  processSelected(selected, (link) => startBrowserDownload(link.url, link.name), signal);

export const pushSelectedToAria2 = async (
  selected: readonly StorageEntry[],
  config: Aria2Config,
  signal: AbortSignal,
): Promise<TransferResult> => {
  validateAria2RpcUrl(config.rpcUrl);
  return processSelected(selected, (link) => addAria2Uri(config, link, signal), signal);
};

export const pushSelectedToIdm = async (
  selected: readonly StorageEntry[],
  config: IdmConfig,
  signal: AbortSignal,
): Promise<TransferResult> => {
  validateIdmClientId(config.clientId);
  return processSelected(
    selected,
    (link, file) => addIdmDownload(config, link, file.size, signal),
    signal,
  );
};
