export class ApplicationError extends Error {
  constructor(operation: string, message: string) {
    super(`${operation}：${message}`);
    this.name = 'ApplicationError';
  }
}

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
