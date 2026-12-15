import { ApplicationError } from '@/core/errors';
import { requestText } from '@/core/http';
import { isObject, optionalString, parseObject, requireString } from '@/core/validation';
import type { DownloadLink } from '@/platform/115/download-api';

export interface Aria2Config {
  rpcUrl: string;
  secret: string;
}

export const validateAria2RpcUrl = (value: string): void => {
  const { protocol } = new URL(value);
  if (protocol !== 'https:' && protocol !== 'http:') {
    throw new TypeError('aria2 RPC 地址仅支持 HTTP 或 HTTPS');
  }
};

export const addAria2Uri = async (
  config: Aria2Config,
  link: DownloadLink,
  signal: AbortSignal,
): Promise<void> => {
  const operation = `推送“${link.name}”到 aria2`;
  const options = { out: link.name, 'user-agent': navigator.userAgent };
  const params = config.secret
    ? [`token:${config.secret}`, [link.url.href], options]
    : [[link.url.href], options];
  const body = await requestText({
    operation,
    method: 'POST',
    url: config.rpcUrl,
    signal,
    data: JSON.stringify({
      id: crypto.randomUUID(),
      jsonrpc: '2.0',
      method: 'aria2.addUri',
      params,
    }),
    headers: { 'Content-Type': 'application/json' },
  });
  const response = parseObject(body, operation);
  if (isObject(response.error)) {
    throw new ApplicationError(
      operation,
      optionalString(response.error, 'message') || 'aria2 拒绝了请求',
    );
  }
  requireString(response, 'result', operation);
};
