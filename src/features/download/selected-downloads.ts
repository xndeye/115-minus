import { ApplicationError } from '@/core/errors';
import { processFiles, type TransferResult } from '@/features/download/file-batch';
import { startBrowserDownload } from '@/features/download/browser-download';
import { getDownloadLink, listFolder, type DownloadLink } from '@/platform/115/download-api';
import type { StorageDirectory, StorageEntry, StorageFile } from '@/platform/115/storage-entry';
import { addAria2Uri, validateAria2RpcUrl, type Aria2Config } from '@/platform/aria2';
import { addIdmDownload, validateIdmClientId, type IdmConfig } from '@/platform/idm';

const collectFiles = async (
  selected: readonly StorageEntry[],
  signal: AbortSignal,
): Promise<StorageFile[]> => {
  const files = new Map<string, StorageFile>();
  const directories: StorageDirectory[] = [];
  const seen = new Set<string>();
  const collect = (entry: StorageEntry): void => {
    if (!entry.isDirectory) {
      files.set(entry.id, entry);
    } else if (!seen.has(entry.id)) {
      seen.add(entry.id);
      directories.push(entry);
    }
  };

  selected.forEach(collect);
  for (const directory of directories) {
    const entries = await listFolder(directory, signal);
    entries.forEach(collect);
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
  return processFiles(files, signal, async (file) => {
    const link = await getDownloadLink(file, signal);
    signal.throwIfAborted();
    return submit(link, file);
  });
};

export const downloadSelectedInBrowser = (
  selected: readonly StorageEntry[],
  signal: AbortSignal,
): Promise<TransferResult> =>
  processSelected(selected, (link) => startBrowserDownload(link.url.href, link.name), signal);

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
