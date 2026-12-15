import { Minus115App } from '@/app/minus115-app';
import { observePage } from '@/core/dom';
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
  findSettingsControl,
  findUploadControl,
  mountSelectionActions,
  type ToolbarControl,
} from '@/platform/115/storage-toolbar';

const attachButton = (
  button: HTMLElement | null,
  target: ToolbarControl | null,
  create: (template: HTMLButtonElement) => HTMLElement,
): HTMLElement | null => {
  if (!target) {
    button?.remove();
    return button;
  }
  const element = button ?? create(target.button);
  if (element.parentElement !== target.container) target.container.append(element);
  return element;
};

export const setupStoragePage = (signal: AbortSignal): (() => void) => {
  const app = new Minus115App();
  document.body.append(app);
  const syncFileItemActions = setupFileItemActions(app, signal);
  const syncAside = setupAside(signal);
  let settingsButton: HTMLElement | null = null;
  let offlineButton: HTMLElement | null = null;
  let selectionActions: ReturnType<typeof mountSelectionActions> | undefined;

  const refresh = observePage(() => {
    syncAside();
    syncFileItemActions();
    settingsButton = attachButton(settingsButton, findSettingsControl(), () =>
      createSettingsButton(app),
    );
    offlineButton = attachButton(offlineButton, findUploadControl(), (template) =>
      createOfflineButton(template, app, signal),
    );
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
      settingsButton?.remove();
      offlineButton?.remove();
      selectionActions?.unmount();
    },
    { once: true },
  );
  return refresh;
};
