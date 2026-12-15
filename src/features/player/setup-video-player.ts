import { getSettings } from '@/features/settings/settings-store';
import { observePage } from '@/core/dom';

const MUTED_KEY = 'video-muted';
const VOLUME_KEY = 'video-volume';

export const setupVideoPlayer = (signal: AbortSignal): (() => void) => {
  let video: HTMLVideoElement | null = null;

  return observePage(() => {
    const current = document.querySelector('video');
    if (!current || current === video) return;
    video = current;

    // 元数据加载后恢复音量，此时原站 UI 已就绪，会收到真实的 volumechange。
    const restore = (): void => {
      current.muted = GM_getValue<boolean>(MUTED_KEY, false);
      current.volume = GM_getValue<number>(VOLUME_KEY, 1);
      current.addEventListener(
        'volumechange',
        () => {
          GM_setValue(MUTED_KEY, current.muted);
          GM_setValue(VOLUME_KEY, current.volume);
        },
        { signal },
      );
    };
    if (current.readyState >= HTMLMediaElement.HAVE_METADATA) restore();
    else current.addEventListener('loadedmetadata', restore, { once: true, signal });

    // 新播放器出现时自动网页全屏。
    if (
      !getSettings().webFullscreen ||
      current.parentElement?.classList.contains('fixed') ||
      document.fullscreenElement
    ) {
      return;
    }
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', cancelable: true }),
    );
  }, signal);
};
