import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs async tasks with cancellation: starting a new task aborts the previous
 * one, and unmounting aborts whatever is in flight. Previous data is kept while
 * reloading so the UI does not flash empty.
 */
export function useAsync(initialData = null) {
  const [state, setState] = useState({ status: 'idle', data: initialData, error: null });
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const run = useCallback(async (task) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const data = await task(controller.signal);
      if (!controller.signal.aborted) setState({ status: 'success', data, error: null });
      return data;
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return undefined;
      setState((s) => ({ ...s, status: 'error', error }));
      return undefined;
    }
  }, []);

  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, run, setData };
}

/** Sets a descriptive page title so screen-reader users know where they are. */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Smogwise` : 'Smogwise';
  }, [title]);
}
