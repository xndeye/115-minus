import { errorMessage } from '@/core/errors';
import type { StorageFile } from '@/platform/115/storage-entry';

export interface TransferResult {
  succeeded: number;
  failed: number;
  firstError?: string;
}

export const processFiles = async <T>(
  files: readonly StorageFile[],
  signal: AbortSignal,
  run: (file: StorageFile) => Promise<T>,
  collect?: (value: T) => void,
): Promise<TransferResult> => {
  const summary: TransferResult = { succeeded: 0, failed: 0 };
  for (const file of files) {
    signal.throwIfAborted();
    let value: T;
    try {
      value = await run(file);
    } catch (error) {
      signal.throwIfAborted();
      summary.failed++;
      summary.firstError ??= `${file.name}：${errorMessage(error)}`;
      continue;
    }
    signal.throwIfAborted();
    collect?.(value);
    summary.succeeded++;
  }
  return summary;
};
