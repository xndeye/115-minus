import { isObject } from '@/core/validation';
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
  aria2Secret?: string;
  idmClientId: string;
  webFullscreen: boolean;
}

const SETTINGS_KEY = 'settings';

const readSettings = (): { preferences: Settings; aria2Secret: string } => {
  const value = GM_getValue<unknown>(SETTINGS_KEY, null);
  const stored = isObject(value) ? value : {};
  const player = stored.preferredExternalPlayer ?? stored.defaultPlayer;
  return {
    preferences: {
      aria2RpcUrl:
        typeof stored.aria2RpcUrl === 'string'
          ? stored.aria2RpcUrl
          : 'http://127.0.0.1:6800/jsonrpc',
      idmClientId: typeof stored.idmClientId === 'string' ? stored.idmClientId : '1',
      webFullscreen: typeof stored.webFullscreen === 'boolean' ? stored.webFullscreen : true,
      preferredExternalPlayer: isExternalPlayerId(player) ? player : 'potplayer',
      playerTemplate: typeof stored.playerTemplate === 'string' ? stored.playerTemplate : '',
      playerUserAgent: typeof stored.playerUserAgent === 'string' ? stored.playerUserAgent : '',
    },
    aria2Secret: typeof stored.aria2Secret === 'string' ? stored.aria2Secret : '',
  };
};

export const getSettings = (): Settings => readSettings().preferences;

export const getAria2Config = (): Aria2Config => {
  const { preferences, aria2Secret } = readSettings();
  return { rpcUrl: preferences.aria2RpcUrl, secret: aria2Secret };
};

export const saveSettings = (value: Settings): void => {
  const aria2RpcUrl = value.aria2RpcUrl.trim();
  const idmClientId = value.idmClientId.trim();
  const playerTemplate = value.playerTemplate.trim();
  const playerUserAgent = value.playerUserAgent.trim();
  validateAria2RpcUrl(aria2RpcUrl);
  validateIdmClientId(idmClientId);
  if (value.preferredExternalPlayer === 'custom') validatePlayerTemplate(playerTemplate);
  getExternalPlayerUserAgent(value.preferredExternalPlayer, playerUserAgent);
  const stored = readSettings();
  const aria2Secret =
    value.aria2Secret ?? (aria2RpcUrl === stored.preferences.aria2RpcUrl ? stored.aria2Secret : '');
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
