import { isObject } from '@/core/validation';
import { validateAria2RpcUrl, type Aria2Config } from '@/platform/aria2';
import { validateIdmClientId } from '@/platform/idm';

export interface Settings {
  aria2RpcUrl: string;
  aria2Secret?: string;
  idmClientId: string;
  webFullscreen: boolean;
}

const SETTINGS_KEY = 'settings';

const readSettings = () => {
  const value = GM_getValue<unknown>(SETTINGS_KEY, null);
  const stored = isObject(value) ? value : {};
  return {
    aria2Secret: typeof stored.aria2Secret === 'string' ? stored.aria2Secret : '',
    aria2RpcUrl:
      typeof stored.aria2RpcUrl === 'string' ? stored.aria2RpcUrl : 'http://127.0.0.1:6800/jsonrpc',
    idmClientId: typeof stored.idmClientId === 'string' ? stored.idmClientId : '1',
    webFullscreen: typeof stored.webFullscreen === 'boolean' ? stored.webFullscreen : true,
  };
};

export const getSettings = (): Settings => {
  const { aria2RpcUrl, idmClientId, webFullscreen } = readSettings();
  return { aria2RpcUrl, idmClientId, webFullscreen };
};

export const getAria2Config = (): Aria2Config => {
  const { aria2RpcUrl, aria2Secret } = readSettings();
  return { rpcUrl: aria2RpcUrl, secret: aria2Secret };
};

export const saveSettings = (value: Settings): void => {
  const aria2RpcUrl = value.aria2RpcUrl.trim();
  const idmClientId = value.idmClientId.trim();
  validateAria2RpcUrl(aria2RpcUrl);
  validateIdmClientId(idmClientId);
  const stored = readSettings();
  const aria2Secret =
    value.aria2Secret ?? (aria2RpcUrl === stored.aria2RpcUrl ? stored.aria2Secret : '');
  GM_setValue(SETTINGS_KEY, {
    aria2RpcUrl,
    aria2Secret,
    idmClientId,
    webFullscreen: value.webFullscreen,
  });
};
