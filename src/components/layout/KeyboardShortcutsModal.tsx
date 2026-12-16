import React, { useEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string; description: string }[];
}[] = [
  {
    title: 'Playback & Transport',
    items: [
      { keys: 'Space', description: 'Play / Pause active track' },
      { keys: '← / →', description: 'Seek backward / forward 5 seconds' },
      { keys: 'Shift + ← / →', description: 'Previous / Next track' },
      { keys: '↑ / ↓', description: 'Volume up / down' },
      { keys: 'M', description: 'Mute / Unmute audio' },
    ],
  },
  {
    title: 'Library, Loop & Modes',
    items: [
      { keys: 'L', description: 'Save / Remove from Liked Songs' },
      { keys: 'S', description: 'Toggle Shuffle / Smart Shuffle' },
      { keys: 'R', description: 'Cycle Repeat (Off / All / One)' },
      { keys: '[ / ] / \\', description: 'Set A–B Loop Start / End / Clear' },
    ],
  },
  {
    title: 'Navigation & Panels',
    items: [
      { keys: 'Cmd/Ctrl + K or /', description: 'Jump to Search' },
      { keys: 'Q / Y / E', description: 'Toggle Queue / Lyrics / Audio FX Drawer' },
      { keys: 'F', description: 'Toggle Full-Screen Player & Visualizer' },
      { keys: '?', description: 'Open this Shortcuts Reference' },
      { keys: 'Esc', description: 'Close active modal or drawer' },
    ],
  },
];

export const KeyboardShortcutsModal: React.FC = () => {
  const open = useUiStore((s) => s.shortcutsModalOpen);
  const setOpen = useUiStore((s) => s.setShortcutsModalOpen);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sv-shortcuts-title"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl bg-[#242424] border border-white/10 shadow-2xl p-6 space-y-5 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-extrabold text-white">
            <Keyboard className="w-5 h-5 text-[var(--accent)]" />
            <h2 id="sv-shortcuts-title">Keyboard Shortcuts</h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close shortcuts dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                {group.title}
              </h3>
              <div className="divide-y divide-white/10 rounded-lg bg-[#181818] px-3">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="py-2 flex items-center justify-between gap-4 text-xs"
                  >
                    <span className="text-[var(--text-secondary)]">{item.description}</span>
                    <kbd className="px-2 py-0.5 rounded bg-[#2e2e2e] border border-white/15 font-mono-tabular text-[11px] font-semibold text-white shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
