import { isObject, optionalString } from '@/core/validation';
import {
  getExternalPlayerUserAgent,
  isExternalPlayerId,
  validatePlayerTemplate,
  type ExternalPlayerConfig,
} from '@/features/player/external-player';
import { validateAria2RpcUrl, type Aria2Config } from '@/platform/aria2';
import { validateIdmClientId } from '@/platform/idm';

export interface Settings extends ExternalPlayerConfig {
  aria2RpcUrl: string;
  idmClientId: string;
  webFullscreen: boolean;
}

export type SettingsDraft = Settings & { aria2Secret?: string };

const SETTINGS_KEY = 'settings';

const readStoredSettings = (): Record<string, unknown> => {
  const value = GM_getValue<unknown>(SETTINGS_KEY, null);
  return isObject(value) ? value : {};
};

const readAria2RpcUrl = (stored: Record<string, unknown>): string =>
  optionalString(stored, 'aria2RpcUrl', 'http://127.0.0.1:6800/jsonrpc');

export const getSettings = (): Settings => {
  const stored = readStoredSettings();
  const player = stored.preferredExternalPlayer;
  return {
    aria2RpcUrl: readAria2RpcUrl(stored),
    idmClientId: optionalString(stored, 'idmClientId', '1'),
    webFullscreen: typeof stored.webFullscreen === 'boolean' ? stored.webFullscreen : true,
    preferredExternalPlayer: isExternalPlayerId(player) ? player : 'potplayer',
    playerTemplate: optionalString(stored, 'playerTemplate'),
    playerUserAgent: optionalString(stored, 'playerUserAgent'),
  };
};

export const getAria2Config = (): Aria2Config => {
  const stored = readStoredSettings();
  return { rpcUrl: readAria2RpcUrl(stored), secret: optionalString(stored, 'aria2Secret') };
};

export const saveSettings = (value: SettingsDraft): void => {
  const aria2RpcUrl = value.aria2RpcUrl.trim();
  const idmClientId = value.idmClientId.trim();
  const playerTemplate = value.playerTemplate.trim();
  const playerUserAgent = value.playerUserAgent.trim();
  validateAria2RpcUrl(aria2RpcUrl);
  validateIdmClientId(idmClientId);
  if (value.preferredExternalPlayer === 'custom') validatePlayerTemplate(playerTemplate);
  getExternalPlayerUserAgent(value.preferredExternalPlayer, playerUserAgent);
  let { aria2Secret } = value;
  if (aria2Secret === undefined) {
    const current = getAria2Config();
    aria2Secret = aria2RpcUrl === current.rpcUrl ? current.secret : '';
  }
  GM_setValue(SETTINGS_KEY, {
    aria2RpcUrl,
    aria2Secret,
    idmClientId,
    webFullscreen: value.webFullscreen,
    preferredExternalPlayer: value.preferredExternalPlayer,
    playerTemplate,
    playerUserAgent,
  });
};
