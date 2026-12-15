import { Minus115App } from '@/app/minus115-app';
import { observePage } from '@/core/dom';
import {
  createExternalPlayButton,
  createOfflineButton,
  createSelectionDownload,
  createSettingsButton,
  setupFileItemActions,
} from '@/features/storage/storage-page-controls';
import { FILE_CHECKBOX_SELECTOR, hasSelectedFiles } from '@/platform/115/storage-selection';
import { setupAside } from '@/platform/115/storage-sidebar';
import {
  findOfflineToolbarTarget,
  findSelectionDownloadTarget,
  findSettingsTarget,
  mountSelectionActions,
} from '@/platform/115/storage-toolbar';

const attachButton = (
  button: HTMLElement | null,
  target: HTMLElement | null,
  create: (target: HTMLElement) => HTMLElement,
): HTMLElement | null => {
  if (!target) {
    button?.remove();
    return button;
  }
  const element = button ?? create(target);
  if (element.parentElement !== target) target.append(element);
  return element;
};

export const setupStoragePage = (signal: AbortSignal): (() => void) => {
  const app = new Minus115App();
  document.body.append(app);
  const syncFileItemActions = setupFileItemActions(app, signal);
  const syncAside = setupAside(signal);
  let settingsButton: HTMLElement | null = null;
  let offlineButton: HTMLElement | null = null;
  let selectionActions: {
    target: HTMLButtonElement;
    menu: HTMLDivElement;
    play: HTMLDivElement;
    unmount: () => void;
  } | null = null;

  const refresh = observePage(() => {
    syncAside();
    syncFileItemActions();
    settingsButton = attachButton(settingsButton, findSettingsTarget(), () =>
      createSettingsButton(app),
    );
    offlineButton = attachButton(offlineButton, findOfflineToolbarTarget(), (target) =>
      createOfflineButton(target, app, signal),
    );
    const target = hasSelectedFiles() ? findSelectionDownloadTarget() : null;
    if (
      selectionActions &&
      target === selectionActions.target &&
      target.parentElement?.nextElementSibling === selectionActions.menu &&
      selectionActions.menu.nextElementSibling === selectionActions.play
    )
      return;
    selectionActions?.unmount();
    selectionActions = null;
    if (target) {
      const menu = createSelectionDownload(target, app, signal);
      const play = createExternalPlayButton(target, app, signal);
      selectionActions = { target, menu, play, unmount: mountSelectionActions(target, menu, play) };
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
