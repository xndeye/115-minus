import { LitElement, css, html } from 'lit';
import { live } from 'lit/directives/live.js';
import { PLAYER_LABELS, type ExternalPlayerId } from '@/features/player/external-player';
import { getSettings, saveSettings, type Settings } from '@/features/settings/settings-store';
import { featureStyles } from '@/ui/feature-styles';
import { notifyError } from '@/ui/notifications';
import '@/ui/components/minus-dialog';

class SettingsDialog extends LitElement {
  static properties = {
    draft: { state: true },
    openState: { state: true },
  };

  static styles = [
    featureStyles,
    css`
      .settings {
        display: grid;
        gap: 12px;
      }

      h3 {
        margin: 0 0 4px;
        font-size: 15px;
      }

      label {
        display: grid;
        gap: 6px;
      }

      label span {
        color: var(--minus115-muted);
        font-size: 13px;
      }

      label.toggle {
        display: flex;
        align-items: center;
        gap: 8px;
      }
    `,
  ];

  private draft = getSettings();
  private openState = false;

  openDialog(): void {
    this.draft = getSettings();
    this.openState = true;
  }

  private closeDialog(): void {
    this.openState = false;
    this.draft = { ...this.draft, aria2Secret: undefined };
  }

  private updateDraft(changes: Partial<Settings>): void {
    this.draft = { ...this.draft, ...changes };
  }

  private save(): void {
    try {
      saveSettings(this.draft);
    } catch (error) {
      notifyError(this, error);
      return;
    }
    this.closeDialog();
    this.dispatchEvent(new Event('minus-settings-saved'));
  }

  protected render() {
    return html`
      <minus115-dialog
        .heading=${'115- 设置'}
        .open=${this.openState}
        @minus-close=${this.closeDialog}
      >
        <slot name="toasts" slot="toasts"></slot>
        <div class="settings">
          <h3>aria2</h3>
          <label>
            <span>JSON-RPC 地址</span>
            <input
              type="text"
              autocomplete="url"
              placeholder="http://127.0.0.1:6800/jsonrpc"
              .value=${this.draft.aria2RpcUrl}
              @input=${(event: Event) =>
                this.updateDraft({ aria2RpcUrl: (event.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <label>
            <span>RPC 密钥（未设置时留空）</span>
            <input
              type="password"
              autocomplete="off"
              .value=${this.draft.aria2Secret ?? ''}
              @input=${(event: Event) =>
                this.updateDraft({ aria2Secret: (event.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <h3>IDM</h3>
          <label>
            <span>IDM Integration Module 扩展本地存储中的 client 值</span>
            <input
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="1"
              .value=${this.draft.idmClientId}
              @input=${(event: Event) =>
                this.updateDraft({ idmClientId: (event.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <h3>播放器</h3>
          <label>
            <span>首选外部播放器</span>
            <select
              @change=${(event: Event) => {
                this.updateDraft({
                  preferredExternalPlayer: (event.currentTarget as HTMLSelectElement)
                    .value as ExternalPlayerId,
                  playerUserAgent: '',
                });
              }}
            >
              ${Object.entries(PLAYER_LABELS).map(
                ([id, label]) =>
                  html`<option
                    value=${id}
                    .selected=${live(this.draft.preferredExternalPlayer === id)}
                    >${label}</option
                  >`,
              )}
            </select>
          </label>
          ${this.draft.preferredExternalPlayer === 'custom'
            ? html`<label>
                <span>播放器协议（{url} 为编码直链，{rawUrl} 为原始直链）</span>
                <input
                  type="text"
                  placeholder="player://open?url={url}"
                  .value=${this.draft.playerTemplate}
                  @input=${(event: Event) =>
                    this.updateDraft({
                      playerTemplate: (event.currentTarget as HTMLInputElement).value,
                    })}
                />
              </label>`
            : null}
          ${this.draft.preferredExternalPlayer !== 'potplayer'
            ? html`<label>
                <span>播放器 User-Agent（须与播放请求一致）</span>
                <input
                  type="text"
                  placeholder=${this.draft.preferredExternalPlayer === 'mpv' ||
                  this.draft.preferredExternalPlayer === 'iina'
                    ? 'libmpv'
                    : ''}
                  .value=${this.draft.playerUserAgent}
                  @input=${(event: Event) =>
                    this.updateDraft({
                      playerUserAgent: (event.currentTarget as HTMLInputElement).value,
                    })}
                />
              </label>`
            : null}
          <label class="toggle">
            <input
              type="checkbox"
              .checked=${this.draft.webFullscreen}
              @change=${(event: Event) =>
                this.updateDraft({
                  webFullscreen: (event.currentTarget as HTMLInputElement).checked,
                })}
            />
            <span>播放器自动网页全屏</span>
          </label>
        </div>
        <div class="actions" slot="footer">
          <button type="button" @click=${this.closeDialog}>取消</button>
          <button class="primary" type="button" @click=${this.save}>保存</button>
        </div>
      </minus115-dialog>
    `;
  }
}

if (!customElements.get('minus115-settings-dialog')) {
  customElements.define('minus115-settings-dialog', SettingsDialog);
}

declare global {
  interface HTMLElementTagNameMap {
    'minus115-settings-dialog': SettingsDialog;
  }
}
