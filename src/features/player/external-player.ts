export const PLAYER_LABELS = {
  potplayer: 'PotPlayer',
  vlc: 'VLC（vlc-x-callback）',
  mpv: 'mpv（mpv-handler）',
  iina: 'IINA',
  custom: '自定义',
} as const;

export type ExternalPlayerId = keyof typeof PLAYER_LABELS;

export interface ExternalPlayerConfig {
  preferredExternalPlayer: ExternalPlayerId;
  playerTemplate: string;
  playerUserAgent: string;
}
const DEFAULT_USER_AGENTS: Readonly<Partial<Record<ExternalPlayerId, string>>> = {
  potplayer: '115-minus-player',
  mpv: 'libmpv',
  iina: 'libmpv',
};
const TEMPLATE_TOKEN = /\{(rawUrl|url)\}/g;
const DISALLOWED_SCHEMES = new Set([
  'about',
  'blob',
  'chrome',
  'chrome-extension',
  'data',
  'edge',
  'file',
  'filesystem',
  'ftp',
  'http',
  'https',
  'intent',
  'javascript',
  'microsoft-edge',
  'ms-msdt',
  'search-ms',
  'ws',
  'wss',
]);

export const isExternalPlayerId = (value: unknown): value is ExternalPlayerId =>
  typeof value === 'string' && Object.hasOwn(PLAYER_LABELS, value);

export const validatePlayerTemplate = (template: string): void => {
  const prefix = /^[a-z][a-z0-9+.-]*:\/\//i.exec(template)?.[0];
  if (
    !prefix ||
    DISALLOWED_SCHEMES.has(prefix.slice(0, -3).toLowerCase()) ||
    /[\s"'<>]/.test(template)
  ) {
    throw new Error('请输入本地播放器的 URL 协议，例如 player://open?url={url}');
  }
  const withoutTokens = template.replace(TEMPLATE_TOKEN, '');
  if (withoutTokens === template || /[{}]/.test(withoutTokens)) {
    throw new Error('请在自定义播放器模板中显式填写 {url} 或 {rawUrl}');
  }
};

export const getDefaultPlayerUserAgent = (player: ExternalPlayerId): string =>
  DEFAULT_USER_AGENTS[player] ?? '';

export const getExternalPlayerUserAgent = (
  player: ExternalPlayerId,
  customValue: string,
): string => {
  if (player === 'potplayer') return getDefaultPlayerUserAgent(player);
  const configured = customValue.trim();
  if (/[^\x20-\x7E]/.test(configured)) {
    throw new Error('播放器 User-Agent 必须为单行 ASCII 文本');
  }
  const userAgent = configured || getDefaultPlayerUserAgent(player);
  if (userAgent) return userAgent;
  throw new Error(`请填写 ${PLAYER_LABELS[player]} 实际使用的 User-Agent`);
};

export const buildPlayerUrl = (
  player: ExternalPlayerId,
  url: string,
  customTemplate: string,
): string => {
  switch (player) {
    case 'potplayer':
      return `potplayer:${url} /user_agent=${getDefaultPlayerUserAgent(player)}`;
    case 'vlc':
      return `vlc-x-callback://x-callback-url/stream?url=${encodeURIComponent(url)}`;
    case 'mpv':
      return `mpv-handler://play/${btoa(url).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
    case 'iina':
      return `iina://open?url=${encodeURIComponent(url)}`;
    case 'custom': {
      validatePlayerTemplate(customTemplate);
      const encoded = encodeURIComponent(url);
      return customTemplate.replace(TEMPLATE_TOKEN, (_, token: string) =>
        token === 'rawUrl' ? url : encoded,
      );
    }
  }
};
