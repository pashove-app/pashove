/**
 * Pile d'historique annuler / rétablir de l'éditeur de thèmes.
 *
 * Chaque entrée est un instantané immuable du document. Les frappes clavier
 * successives sur le même champ (même `key` dans une fenêtre de 800 ms) sont
 * fusionnées pour qu'un « Ctrl+Z » annule la saisie complète d'un mot plutôt
 * qu'une seule lettre.
 */

export type HistoryStack<T> = {
  past: T[];
  present: T;
  future: T[];
  lastKey: string | null;
  lastAt: number;
};

export const HISTORY_LIMIT = 80;
export const COALESCE_WINDOW_MS = 800;

export function createHistory<T>(present: T): HistoryStack<T> {
  return { past: [], present, future: [], lastKey: null, lastAt: 0 };
}

export function canUndo<T>(stack: HistoryStack<T>): boolean {
  return stack.past.length > 0;
}

export function canRedo<T>(stack: HistoryStack<T>): boolean {
  return stack.future.length > 0;
}

export function pushHistory<T>(
  stack: HistoryStack<T>,
  next: T,
  options: { key?: string; now?: number; limit?: number } = {},
): HistoryStack<T> {
  if (next === stack.present) return stack;

  const now = options.now ?? Date.now();
  const limit = options.limit ?? HISTORY_LIMIT;
  const key = options.key ?? null;
  const coalesce =
    key !== null &&
    stack.lastKey === key &&
    now - stack.lastAt <= COALESCE_WINDOW_MS &&
    stack.past.length > 0;

  if (coalesce) {
    return {
      ...stack,
      present: next,
      future: [],
      lastAt: now,
    };
  }

  const past = [...stack.past, stack.present];
  if (past.length > limit) past.shift();

  return {
    past,
    present: next,
    future: [],
    lastKey: key,
    lastAt: now,
  };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const past = stack.past.slice(0, -1);
  const previous = stack.past[stack.past.length - 1];
  return {
    past,
    present: previous,
    future: [stack.present, ...stack.future],
    lastKey: null,
    lastAt: 0,
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const [next, ...future] = stack.future;
  return {
    past: [...stack.past, stack.present],
    present: next,
    future,
    lastKey: null,
    lastAt: 0,
  };
}

/** Remplace le document courant sans toucher à l'historique (sauvegarde, reset). */
export function replacePresent<T>(stack: HistoryStack<T>, present: T): HistoryStack<T> {
  return { past: [], present, future: [], lastKey: null, lastAt: 0 };
}
