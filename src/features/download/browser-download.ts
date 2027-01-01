import type { StorageFile } from '@/platform/115/storage-entry';
import { getDownloadLink } from '@/platform/115/download-api';

export const startBrowserDownload = (url: string, name: string): void => {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.hidden = true;
  document.body.appendChild(anchor);
  window.setTimeout(() => anchor.remove(), 100);
  anchor.click();
};

export const downloadFileInBrowser = async (
  file: StorageFile,
  signal: AbortSignal,
): Promise<void> => {
  const link = await getDownloadLink(file, signal);
  signal.throwIfAborted();
  startBrowserDownload(link.url.href, link.name);
};
