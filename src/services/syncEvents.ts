type ChangeListener = () => void;

let listener: ChangeListener | null = null;

export function registerLocalChangeHandler(handler: ChangeListener | null): void {
  listener = handler;
}

export function notifyLocalDataChanged(): void {
  listener?.();
}
