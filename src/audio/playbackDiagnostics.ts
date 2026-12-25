export interface PlaybackDiagnosticEntry {
  at: string;
  event: string;
  detail?: string;
}

const MAX_ENTRIES = 35;
const entries: PlaybackDiagnosticEntry[] = [];
const listeners = new Set<() => void>();

export function logPlaybackEvent(event: string, detail?: string): void {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  entries.push({ at: time, event, detail });
  if (entries.length > MAX_ENTRIES) {
    entries.splice(0, entries.length - MAX_ENTRIES);
  }
  listeners.forEach((fn) => fn());
}

export function getPlaybackDiagnostics(): PlaybackDiagnosticEntry[] {
  return [...entries];
}

export function clearPlaybackDiagnostics(): void {
  entries.length = 0;
  listeners.forEach((fn) => fn());
}

export function subscribePlaybackDiagnostics(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
