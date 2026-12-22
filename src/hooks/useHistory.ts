import { useCallback, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function useHistory<T>(initialPresent: T, maxDepth = 60) {
  const [state, setState] = useState<HistoryState<T>>({
    past: [],
    present: initialPresent,
    future: [],
  });

  const set = useCallback(
    (updater: T | ((prev: T) => T), recordHistory = true) => {
      setState((curr) => {
        const nextPresent =
          typeof updater === 'function'
            ? (updater as (prev: T) => T)(curr.present)
            : updater;
        if (Object.is(nextPresent, curr.present)) return curr;
        if (!recordHistory) {
          return { ...curr, present: nextPresent };
        }
        const nextPast = [...curr.past, curr.present];
        if (nextPast.length > maxDepth) {
          nextPast.shift();
        }
        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [maxDepth],
  );

  const undo = useCallback(() => {
    setState((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      return {
        past: curr.past.slice(0, -1),
        present: previous,
        future: [curr.present, ...curr.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setState((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      return {
        past: [...curr.past, curr.present],
        present: next,
        future: curr.future.slice(1),
      };
    });
  }, []);

  const reset = useCallback((nextPresent: T) => {
    setState({ past: [], present: nextPresent, future: [] });
  }, []);

  return {
    value: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    set,
    undo,
    redo,
    reset,
  };
}
