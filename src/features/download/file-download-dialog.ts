import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { downloadFileInBrowser } from '@/features/download/browser-download';
import { downloadSelectedInBrowser } from '@/features/download/selected-downloads';
import { downloadPlaybackPlaylist, playExternally } from '@/features/player/external-playback';
import { listFolder } from '@/platform/115/download-api';
import type { StorageEntry, StorageDirectory, StorageFile } from '@/platform/115/storage-entry';
import { featureStyles } from '@/ui/feature-styles';
import { notifyError } from '@/ui/notifications';
import '@/ui/components/minus-dialog';

type FileSelection =
  | { action: 'download'; entries: readonly StorageEntry[] }
  | { action: 'play'; entries: readonly StorageFile[] };

class FileDownloadDialog extends LitElement {
  static properties = {
    selection: { state: true },
    pendingCodes: { state: true },
    loadingDirectories: { state: true },
    openState: { state: true },
    batchPending: { state: true },
  };

  static styles = [
    featureStyles,
    css`
      ul {
        margin: 0;
        padding-left: 22px;
        list-style: none;
      }

      .tree-root {
        max-height: 55vh;
        padding-left: 0;
        overflow: auto;
      }

      li {
        margin: 3px 0;
      }

      summary {
        padding: 5px 4px;
        border-radius: 4px;
        cursor: pointer;
        user-select: none;
      }

      summary:hover {
        background: var(--minus115-hover);
      }

      .file {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 4px 4px 4px 20px;
      }

      .file-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .folder-status {
        margin-left: 8px;
        color: var(--minus115-muted);
        font-size: 12px;
      }
    `,
  ];

  private selection: FileSelection = { action: 'download', entries: [] };
  private pendingCodes: string[] = [];
  private activeDirectoryRequests = 0;
  private readonly directoryWaiters: Array<() => void> = [];
  private loadingDirectories: string[] = [];
  private readonly directoryEntries = new Map<string, StorageEntry[]>();
  private openState = false;
  private batchPending = false;
  private controller = new AbortController();

  openDialog(selection: FileSelection): void {
    this.controller.abort();
    this.controller = new AbortController();
    this.batchPending = false;
    this.loadingDirectories = [];
    this.pendingCodes = [];
    this.directoryEntries.clear();
    this.selection = selection;
    this.openState = true;
  }

  disconnectedCallback(): void {
    this.controller.abort();
    super.disconnectedCallback();
  }

  private closeDialog(): void {
    this.controller.abort();
    this.openState = false;
  }

  private async listDirectory(directoryId: string, signal: AbortSignal): Promise<StorageEntry[]> {
    if (this.activeDirectoryRequests >= 4) {
      await new Promise<void>((resolve) => this.directoryWaiters.push(resolve));
    } else {
      this.activeDirectoryRequests += 1;
    }
    try {
      signal.throwIfAborted();
      return await listFolder(directoryId, signal);
    } finally {
      const next = this.directoryWaiters.shift();
      if (next) next();
      else this.activeDirectoryRequests -= 1;
    }
  }

  private async loadDirectory(event: Event, node: StorageDirectory): Promise<void> {
    const details = event.currentTarget as HTMLDetailsElement;
    if (
      !details.isConnected ||
      !details.open ||
      this.directoryEntries.has(node.id) ||
      this.loadingDirectories.includes(node.id)
    ) {
      return;
    }
    const { signal } = this.controller;
    this.loadingDirectories = [...this.loadingDirectories, node.id];
    try {
      const children = await this.listDirectory(node.id, signal);
      signal.throwIfAborted();
      this.directoryEntries.set(node.id, children);
      this.requestUpdate();
    } catch (error) {
      if (!signal.aborted) {
        notifyError(this, error);
      }
    } finally {
      if (!signal.aborted) {
        this.loadingDirectories = this.loadingDirectories.filter((id) => id !== node.id);
      }
    }
  }

  private async runFileAction(node: StorageFile): Promise<void> {
    const { action } = this.selection;
    if (this.pendingCodes.includes(node.pickCode) || (action === 'download' && this.batchPending)) {
      return;
    }
    this.pendingCodes = [...this.pendingCodes, node.pickCode];
    const { signal } = this.controller;
    try {
      const run = action === 'download' ? downloadFileInBrowser : playExternally;
      await run(node.pickCode, signal);
    } catch (error) {
      if (!signal.aborted) {
        notifyError(this, error);
      }
    } finally {
      if (!signal.aborted) {
        this.pendingCodes = this.pendingCodes.filter((code) => code !== node.pickCode);
      }
    }
  }

  private get batchDisabled(): boolean {
    return (
      this.batchPending || (this.selection.action === 'download' && this.pendingCodes.length > 0)
    );
  }

  private async runBatchAction(): Promise<void> {
    if (this.batchDisabled) return;
    const { signal } = this.controller;
    const selection = this.selection;
    this.batchPending = true;
    try {
      const { succeeded, failed } =
        selection.action === 'play'
          ? await downloadPlaybackPlaylist(selection.entries, signal)
          : await downloadSelectedInBrowser(selection.entries, signal);
      signal.throwIfAborted();
      const failure = failed[0];
      if (failure) {
        const summary =
          selection.action === 'play'
            ? `播放列表包含 ${succeeded} 个文件，${failed.length} 个取链失败`
            : `已发起 ${succeeded} 个下载，${failed.length} 个失败`;
        notifyError(this, `${summary}。${failure.file.name}：${failure.message}`);
      } else if (succeeded === 0) {
        notifyError(
          this,
          selection.action === 'play' ? '没有可加入播放列表的文件' : '没有可下载的文件',
        );
      }
    } catch (error) {
      if (!signal.aborted) notifyError(this, error);
    } finally {
      if (!signal.aborted) this.batchPending = false;
    }
  }

  private renderNodes(nodes: readonly StorageEntry[]): TemplateResult {
    const downloading = this.selection.action === 'download';
    const actionLabel = downloading ? '下载' : '播放';
    const batchDownloading = downloading && this.batchPending;
    return html`
      <ul>
        ${nodes.map((node) => {
          if (!node.isDirectory) {
            const pending = this.pendingCodes.includes(node.pickCode);
            return html`
              <li class="file">
                <span class="file-name" title=${node.name}>${node.name}</span>
                <button
                  class="link"
                  type="button"
                  ?disabled=${pending || batchDownloading}
                  @click=${() => void this.runFileAction(node)}
                >
                  ${pending ? '获取中…' : actionLabel}
                </button>
              </li>
            `;
          }

          const children = this.directoryEntries.get(node.id);
          return html`
            <li>
              <details @toggle=${(event: Event) => void this.loadDirectory(event, node)}>
                <summary>
                  ${node.name}
                  ${this.loadingDirectories.includes(node.id)
                    ? html`<span class="folder-status">读取中…</span>`
                    : nothing}
                </summary>
                ${children === undefined
                  ? nothing
                  : children.length === 0
                    ? html`<p class="empty">空文件夹</p>`
                    : this.renderNodes(children)}
              </details>
            </li>
          `;
        })}
      </ul>
    `;
  }

  protected render() {
    const playback = this.selection.action === 'play';
    const batchLabel = playback ? '下载 M3U' : '全部下载';
    const pendingLabel = playback ? '生成中…' : '处理中…';
    return html`
      <minus115-dialog
        .heading=${playback ? '外部播放' : '文件下载'}
        .open=${this.openState}
        @minus-close=${this.closeDialog}
      >
        <slot name="toasts" slot="toasts"></slot>
        <div class="tree-root">
          ${keyed(this.controller, this.renderNodes(this.selection.entries))}
        </div>
        <div class="actions" slot="footer">
          <button type="button" @click=${this.closeDialog}>关闭</button>
          <button
            class="primary"
            type="button"
            ?disabled=${this.batchDisabled}
            @click=${this.runBatchAction}
          >
            ${this.batchPending ? pendingLabel : batchLabel}
          </button>
        </div>
      </minus115-dialog>
    `;
  }
}

if (!customElements.get('minus115-file-download')) {
  customElements.define('minus115-file-download', FileDownloadDialog);
}

declare global {
  interface HTMLElementTagNameMap {
    'minus115-file-download': FileDownloadDialog;
  }
}
