import { LitElement, css, html, nothing } from 'lit';
import type { NotificationKind } from '@/ui/notifications';
import type { StorageEntry, StorageFile } from '@/platform/115/storage-entry';
import '@/features/download/file-download-dialog';
import '@/features/settings/settings-dialog';

interface Toast {
  kind: NotificationKind;
  message: string;
}

type Dialog = 'files' | 'settings';

export class Minus115App extends LitElement {
  static properties = {
    activeDialog: { state: true },
    toasts: { state: true },
  };

  static styles = css`
    :host {
      --minus115-primary: #2777f8;
      --minus115-danger: #d03050;
      --minus115-text: #20252b;
      --minus115-muted: #6f7782;
      --minus115-border: #e2e5e9;
      --minus115-surface: #fff;
      --minus115-hover: #f3f5f7;
      --minus115-font: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      display: contents;
    }

    @media (prefers-color-scheme: dark) {
      :host {
        --minus115-text: #e5e7eb;
        --minus115-muted: #a8adb5;
        --minus115-border: #3d424a;
        --minus115-surface: #202328;
        --minus115-hover: #30343b;
      }
    }

    .toasts {
      position: fixed;
      z-index: 2147483647;
      top: 20px;
      left: 50%;
      display: grid;
      width: min(440px, calc(100vw - 32px));
      justify-items: center;
      gap: 10px;
      pointer-events: none;
      transform: translateX(-50%);
    }

    .toast {
      box-sizing: border-box;
      min-width: min(160px, 100%);
      max-width: 100%;
      padding: 11px 14px;
      border: 1px solid var(--minus115-border);
      border-radius: 7px;
      color: var(--minus115-text);
      background: var(--minus115-surface);
      box-shadow: 0 8px 28px rgb(0 0 0 / 20%);
      font-family: var(--minus115-font);
      line-height: 1.45;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
      pointer-events: auto;
    }

    .toast.success {
      border-left: 4px solid #18a058;
    }

    .toast.error {
      border-left: 4px solid var(--minus115-danger);
    }
  `;

  private activeDialog: Dialog | null = null;
  private toasts: Toast[] = [];
  private readonly toastTimers = new Set<number>();

  disconnectedCallback(): void {
    this.toastTimers.forEach((timer) => window.clearTimeout(timer));
    this.toastTimers.clear();
    this.toasts = [];
    this.activeDialog = null;
    super.disconnectedCallback();
  }

  openFileDownload(selected: readonly StorageEntry[]): void {
    this.getFeature('minus115-file-download').openDialog({ action: 'download', entries: selected });
    this.activeDialog = 'files';
  }

  openExternalPlayback(selected: readonly StorageFile[]): void {
    this.getFeature('minus115-file-download').openDialog({ action: 'play', entries: selected });
    this.activeDialog = 'files';
  }

  async openSettings(): Promise<void> {
    await this.updateComplete;
    if (!this.isConnected) return;
    this.getFeature('minus115-settings-dialog').openDialog();
    this.activeDialog = 'settings';
  }

  private handleError(event: CustomEvent<string>): void {
    this.showNotification('error', event.detail);
  }

  private dialogClosed(dialog: Dialog): void {
    if (this.activeDialog === dialog) this.activeDialog = null;
  }

  showNotification(kind: NotificationKind, message: string): void {
    const toast: Toast = { kind, message };
    this.toasts = [...this.toasts, toast];
    const timer = window.setTimeout(
      () => {
        this.toastTimers.delete(timer);
        this.toasts = this.toasts.filter((item) => item !== toast);
      },
      kind === 'error' ? 6_000 : 3_000,
    );
    this.toastTimers.add(timer);
  }

  private getFeature<Tag extends keyof HTMLElementTagNameMap>(
    selector: Tag,
  ): HTMLElementTagNameMap[Tag] {
    const feature = this.renderRoot.querySelector(selector);
    if (!feature) {
      throw new Error(`115- UI 组件尚未挂载：${selector}`);
    }
    return feature;
  }

  private renderToasts() {
    return html`
      <div class="toasts" slot="toasts" aria-live="polite">
        ${this.toasts.map((toast) => html`<div class="toast ${toast.kind}">${toast.message}</div>`)}
      </div>
    `;
  }

  protected render() {
    return html`
      <minus115-file-download
        @minus-error=${this.handleError}
        @minus-dialog-closed=${() => this.dialogClosed('files')}
      >
        ${this.activeDialog === 'files' ? this.renderToasts() : nothing}
      </minus115-file-download>
      <minus115-settings-dialog
        @minus-error=${this.handleError}
        @minus-dialog-closed=${() => this.dialogClosed('settings')}
        @minus-settings-saved=${() => this.showNotification('success', '设置已保存')}
      >
        ${this.activeDialog === 'settings' ? this.renderToasts() : nothing}
      </minus115-settings-dialog>
      ${this.activeDialog === null ? this.renderToasts() : nothing}
    `;
  }
}

if (!customElements.get('minus115-app')) {
  customElements.define('minus115-app', Minus115App);
}

declare global {
  interface HTMLElementTagNameMap {
    'minus115-app': Minus115App;
  }
}
