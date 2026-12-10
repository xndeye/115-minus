import { errorMessage } from '@/core/errors';

export type NotificationKind = 'error' | 'success';

export const notifyError = (target: EventTarget, error: unknown): void => {
  target.dispatchEvent(new CustomEvent<string>('minus-error', { detail: errorMessage(error) }));
};
