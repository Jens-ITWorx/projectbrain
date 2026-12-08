import { appLogger } from "@/shared/lib/appLogger";

export const readProjectJson = <T,>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch (error) {
    appLogger.warn("Failed to read browser storage item", { key, error });
    return fallback;
  }
};

export const writeProjectJson = (key: string, value: unknown) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    appLogger.warn("Failed to write browser storage item", { key, error });
  }
};

export const removeProjectJson = (key: string) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    appLogger.warn("Failed to remove browser storage item", { key, error });
  }
};
