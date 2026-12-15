import '@/app/minus115-app';
import { observePage } from '@/core/dom';
import { errorMessage } from '@/core/errors';
import {
  createOfflineButton,
  createSelectionActions,
  createSettingsButton,
  setupFileItemActions,
} from '@/features/storage/storage-page-controls';
import { FILE_CHECKBOX_SELECTOR, hasSelectedFiles } from '@/platform/115/storage-selection';
import { setupAside } from '@/platform/115/storage-sidebar';
import {
  findSelectionToolbar,
  findSettingsTarget,
  findUploadControl,
  mountSelectionActions,
} from '@/platform/115/storage-toolbar';

export const setupStoragePage = (signal: AbortSignal): (() => void) => {
  const app = document.createElement('minus115-app');
  const mountApp = (): void => {
    const body = document.body;
    if (body && app.parentElement !== body) body.append(app);
  };
  mountApp();
  const syncFileItemActions = setupFileItemActions(app, signal);
  const syncAside = setupAside(signal);
  const settingsButton = createSettingsButton(() => {
    if (signal.aborted) return;
    mountApp();
    void app.openSettings().catch((error) => app.showNotification('error', errorMessage(error)));
  });
  let offlineButton: HTMLElement | null = null;
  let selectionActions: ReturnType<typeof mountSelectionActions> | undefined;

  const refresh = observePage(() => {
    const body = document.body;
    if (!body) return;
    mountApp();
    syncAside();
    syncFileItemActions();

    const settingsTarget = findSettingsTarget();
    const settingsContainer = settingsTarget ?? body;
    settingsButton.classList.toggle('minus115-settings-floating', !settingsTarget);
    if (settingsButton.parentElement !== settingsContainer)
      settingsContainer.append(settingsButton);

    const upload = findUploadControl();
    if (upload) {
      offlineButton ??= createOfflineButton(app, signal);
      if (offlineButton.className !== upload.button.className) {
        offlineButton.className = upload.button.className;
      }
      if (upload.anchor.nextElementSibling !== offlineButton) upload.anchor.after(offlineButton);
    } else {
      offlineButton?.remove();
    }

    const target = hasSelectedFiles() ? findSelectionToolbar() : null;
    if (selectionActions?.matches(target)) return;
    selectionActions?.unmount();
    selectionActions = undefined;
    if (target) {
      const { menu, play } = createSelectionActions(target, app, signal);
      selectionActions = mountSelectionActions(target, menu, play);
    }
  }, signal);

  document.addEventListener(
    'change',
    (event) => {
      if (
        event.target instanceof HTMLInputElement &&
        event.target.matches(FILE_CHECKBOX_SELECTOR)
      ) {
        refresh();
      }
    },
    { capture: true, signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      app.remove();
      settingsButton.remove();
      offlineButton?.remove();
      selectionActions?.unmount();
    },
    { once: true },
  );
  return refresh;
};
