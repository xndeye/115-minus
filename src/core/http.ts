import { ApplicationError } from '@/core/errors';

interface HttpRequest {
  operation: string;
  method: 'GET' | 'POST';
  url: string;
  data?: string;
  headers?: Record<string, string>;
  signal: AbortSignal;
}

export const requestText = async ({
  operation,
  method,
  url,
  data,
  headers,
  signal,
}: HttpRequest): Promise<string> => {
  signal.throwIfAborted();
  let abort: (() => void) | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const request = GM_xmlhttpRequest({
        method,
        url,
        data,
        headers,
        timeout: 15_000,
        onload: (response) => {
          if (response.status >= 200 && response.status < 300) {
            resolve(response.responseText);
          } else {
            reject(new ApplicationError(operation, `请求失败，状态码 ${response.status}`));
          }
        },
        onerror: () => reject(new ApplicationError(operation, '网络请求失败')),
        ontimeout: () => reject(new ApplicationError(operation, '网络请求超时')),
        onabort: () => reject(signal.reason ?? new DOMException('请求已取消', 'AbortError')),
      });
      abort = () => {
        reject(signal.reason);
        request.abort();
      };
      signal.addEventListener('abort', abort, { once: true });
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
  }
};
