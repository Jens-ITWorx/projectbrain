import { useCallback, useEffect, useRef, useState } from "react";

export type AsyncResourceState<T> = {
  data: T | undefined;
  isLoading: boolean;
  error: Error | undefined;
  reload: () => void;
};

type UseAsyncResourceOptions<T> = {
  initialData?: T;
  enabled?: boolean;
  resourceKey?: unknown;
};

type AsyncResourceInternalState<T> = {
  identity: unknown;
  data: T | undefined;
  isLoading: boolean;
  error: Error | undefined;
};

export const resolveAsyncResourceIdentity = <T,>(
  load: () => T | Promise<T>,
  resourceKey: unknown,
) => resourceKey ?? load;

export const resolveAsyncResourceSnapshot = <T,>(
  state: AsyncResourceInternalState<T>,
  identity: unknown,
  enabled: boolean,
  initialData: T | undefined,
): Pick<AsyncResourceState<T>, "data" | "isLoading" | "error"> => {
  if (!Object.is(state.identity, identity)) {
    return {
      data: initialData,
      isLoading: enabled,
      error: undefined,
    };
  }

  return {
    data: state.data,
    isLoading: state.isLoading,
    error: state.error,
  };
};

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error("Unknown async resource error");

export const retainResourceData = <T,>(state: AsyncResourceInternalState<T>, identity: unknown, initialData: T | undefined) =>
  Object.is(state.identity, identity) ? state.data : initialData;

export const useAsyncResource = <T,>(
  load: () => T | Promise<T>,
  options: UseAsyncResourceOptions<T> = {},
): AsyncResourceState<T> => {
  const { enabled = true, initialData, resourceKey } = options;
  const identity = resolveAsyncResourceIdentity(load, resourceKey);
  const loadRef = useRef(load);
  const initialDataRef = useRef(initialData);
  const [state, setState] = useState<AsyncResourceInternalState<T>>(() => ({
    identity,
    data: initialData,
    isLoading: enabled && initialData === undefined,
    error: undefined,
  }));
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setReloadKey((current) => current + 1);
  }, []);

  useEffect(() => {
    loadRef.current = load;
    initialDataRef.current = initialData;
  }, [initialData, load]);

  useEffect(() => {
    const nextInitialData = initialDataRef.current;

    if (!enabled) {
      setState({ identity, data: nextInitialData, isLoading: false, error: undefined });
      return;
    }

    let cancelled = false;
    setState((previous) => ({ identity, data: retainResourceData(previous, identity, nextInitialData), isLoading: true, error: undefined }));

    Promise.resolve()
      .then(() => loadRef.current())
      .then((nextData) => {
        if (!cancelled) setState({ identity, data: nextData, isLoading: false, error: undefined });
      })
      .catch((nextError: unknown) => {
        if (!cancelled) setState((previous) => ({ identity, data: retainResourceData(previous, identity, nextInitialData), isLoading: false, error: toError(nextError) }));
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, identity, reloadKey]);

  const snapshot = resolveAsyncResourceSnapshot(state, identity, enabled, initialData);

  return {
    ...snapshot,
    reload,
  };
};
