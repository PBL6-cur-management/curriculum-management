export interface UnsavedChangesPrompt {
  title: string;
  content: string;
  okText?: string;
  cancelText?: string;
}

export interface UnsavedGuardEntry {
  isDirty: () => boolean;
  prompt: UnsavedChangesPrompt;
  onDiscard?: () => void;
}

const guards = new Set<UnsavedGuardEntry>();
let bypassDepth = 0;

export function registerUnsavedGuard(entry: UnsavedGuardEntry): () => void {
  guards.add(entry);
  return () => {
    guards.delete(entry);
  };
}

export function getActiveUnsavedGuards(): UnsavedGuardEntry[] {
  return [...guards].filter((entry) => entry.isDirty());
}

export function isUnsavedGuardBypassed(): boolean {
  return bypassDepth > 0;
}

export function runWithUnsavedGuardBypassed<T>(fn: () => T): T {
  bypassDepth += 1;
  try {
    return fn();
  } finally {
    bypassDepth -= 1;
  }
}
