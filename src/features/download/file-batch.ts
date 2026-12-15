import { errorMessage } from '@/core/errors';
import type { StorageFile } from '@/platform/115/storage-entry';

export const CONCURRENCY = 4;

export interface TransferResult {
  succeeded: number;
  failed: number;
  firstError?: string;
}

// 每批并发执行，按选择顺序收集结果，避免播放列表被网络响应顺序打乱。
export const processFiles = async <T>(
  files: readonly StorageFile[],
  signal: AbortSignal,
  run: (file: StorageFile) => Promise<T>,
  collect?: (value: T) => void,
): Promise<TransferResult> => {
  const summary: TransferResult = { succeeded: 0, failed: 0 };
  for (let offset = 0; offset < files.length; offset += CONCURRENCY) {
    signal.throwIfAborted();
    const batch = files.slice(offset, offset + CONCURRENCY);
    const results = await Promise.allSettled(batch.map(run));
    signal.throwIfAborted();
    for (const [index, result] of results.entries()) {
      if (result.status === 'fulfilled') {
        summary.succeeded++;
        collect?.(result.value);
      } else {
        summary.failed++;
        summary.firstError ??= `${batch[index]!.name}：${errorMessage(result.reason)}`;
      }
    }
  }
  return summary;
};
