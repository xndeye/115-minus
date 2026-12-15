import { ApplicationError } from '@/core/errors';
import { startBrowserDownload } from '@/features/download/browser-download';
import { processFiles, type TransferResult } from '@/features/download/file-batch';
import { buildPlayerUrl, getExternalPlayerUserAgent } from '@/features/player/external-player';
import { getSettings } from '@/features/settings/settings-store';
import { getDownloadLink, type DownloadLink } from '@/platform/115/download-api';
import type { StorageFile } from '@/platform/115/storage-entry';

let prepared: { key: string; playerUrl: string; expiresAt: number } | undefined;

const getPlaybackLink = async (
  pickCode: string,
  userAgent: string,
  signal: AbortSignal,
): Promise<DownloadLink> => {
  const link = await getDownloadLink(pickCode, signal, userAgent);
  if (link.url.searchParams.get('f') === '3') {
    throw new ApplicationError('外部播放', '115 返回的直链需要浏览器会话');
  }
  return link;
};

export const playExternally = async (pickCode: string, signal: AbortSignal): Promise<void> => {
  signal.throwIfAborted();
  const { preferredExternalPlayer, playerTemplate, playerUserAgent } = getSettings();
  const userAgent = getExternalPlayerUserAgent(preferredExternalPlayer, playerUserAgent);
  const key = JSON.stringify([pickCode, preferredExternalPlayer, playerTemplate, userAgent]);
  let playerUrl: string;
  if (prepared?.key === key && prepared.expiresAt > Date.now()) {
    playerUrl = prepared.playerUrl;
  } else {
    const { url } = await getPlaybackLink(pickCode, userAgent, signal);
    playerUrl = buildPlayerUrl(preferredExternalPlayer, url.href, playerTemplate);
  }
  signal.throwIfAborted();
  if (navigator.userActivation?.isActive === false) {
    prepared = { key, playerUrl, expiresAt: Date.now() + 30_000 };
    throw new ApplicationError('外部播放', '播放地址已就绪，请再点击一次播放');
  }
  prepared = undefined;
  window.location.assign(playerUrl);
};

export const downloadPlaybackPlaylist = async (
  files: readonly StorageFile[],
  signal: AbortSignal,
): Promise<TransferResult> => {
  const { preferredExternalPlayer, playerUserAgent } = getSettings();
  const userAgent = getExternalPlayerUserAgent(preferredExternalPlayer, playerUserAgent);
  const entries: string[] = [];
  const summary = await processFiles(
    files,
    signal,
    (file) => getPlaybackLink(file.pickCode, userAgent, signal),
    ({ name, url }) => {
      const title = name.replace(/[\r\n]/g, ' ');
      entries.push(`#EXTINF:-1,${title}\n#EXTVLCOPT:http-user-agent=${userAgent}\n${url.href}`);
    },
  );
  signal.throwIfAborted();
  if (entries.length) {
    const playlist = `#EXTM3U\n${entries.join('\n')}\n`;
    const blobUrl = URL.createObjectURL(
      new Blob([playlist], { type: 'audio/x-mpegurl;charset=utf-8' }),
    );
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000);
    startBrowserDownload(blobUrl, '115-外部播放.m3u');
  }
  return summary;
};
