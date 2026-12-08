export const appLogger = {
  error: (message: string, error?: unknown) => {
    if (import.meta.env.DEV) {
      console.error(message, error);
    }
  },
  warn: (message: string, details?: unknown) => {
    if (import.meta.env.DEV) {
      console.warn(message, details);
    }
  },
};
