import React, { useState } from 'react';
import { AlertCircle, Plus, Repeat, Sliders, Timer, Trash2 } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useAudioFxStore } from '../../stores/useAudioFxStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlaybackTimeStore } from '../../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { VibeMode } from '../../types/audio';
import { formatDuration } from '../../utils/formatTime';

const BAND_LABELS = ['60Hz', '230', '910', '3.6k', '14k'] as const;

export const AudioFxPanel: React.FC = () => {
  const {
    presets,
    activePresetId,
    preampDb,
    bandGainsDb,
    eqBypassed,
    vibeMode,
    crossfadeSec,
    playbackRate,
    sleepTimer,
    selectPreset,
    setBandGain,
    setPreampDb,
    toggleEqBypass,
    setVibeMode,
    setCrossfadeSec,
    setPlaybackRate,
    saveCustomPreset,
    deleteCustomPreset,
    startSleepTimer,
    cancelSleepTimer,
  } = useAudioFxStore();

  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const abLoop = usePlayerStore((s) => s.abLoop);
  const setAbPointA = usePlayerStore((s) => s.setAbPointA);
  const setAbPointB = usePlayerStore((s) => s.setAbPointB);
  const clearAbLoop = usePlayerStore((s) => s.clearAbLoop);
  const currentTimeSec = usePlaybackTimeStore((s) => s.currentTimeSec);

  const [newPresetName, setNewPresetName] = useState('');
  const [savingOpen, setSavingOpen] = useState(false);

  const isYouTubeActive =
    currentTrack?.sourceType === 'youtube' && !currentTrack.isOfflineReady;
  const activePreset = presets.find((p) => p.id === activePresetId);

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    await saveCustomPreset(newPresetName);
    setNewPresetName('');
    setSavingOpen(false);
  };

  return (
    <div className="space-y-4">
      {isYouTubeActive && (
        <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-start gap-2 text-[11px] text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            YouTube playback uses YouTube&apos;s built-in audio stream—Equalizer &amp; Crossfade
            automatically resume on your next Audius or Local track.
          </span>
        </div>
      )}

      {/* 5-Band Graphic EQ */}
      <section className="p-3.5 rounded-lg bg-[#242424] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>5-Band EQ</span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={!eqBypassed}
            onClick={toggleEqBypass}
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
              !eqBypassed ? 'bg-[var(--accent)] text-black' : 'bg-[#121212] text-[var(--text-secondary)]'
            }`}
          >
            {eqBypassed ? 'BYPASSED' : 'ACTIVE'}
          </button>
        </div>

        {/* Preset Selector + Save/Delete */}
        <div className="flex items-center gap-1.5">
          <select
            value={activePresetId}
            onChange={(e) => selectPreset(e.target.value)}
            aria-label="Select EQ Preset"
            className="flex-1 px-2.5 py-1.5 rounded bg-[#181818] text-xs font-semibold text-white outline-none"
          >
            {activePresetId === 'custom-unsaved' && (
              <option value="custom-unsaved">Custom (Unsaved)</option>
            )}
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSavingOpen((v) => !v)}
            title="Save custom EQ preset"
            aria-label="Save custom EQ preset"
            className="p-1.5 rounded bg-[#181818] text-[var(--text-secondary)] hover:text-white"
          >
            <Plus className="w-4 h-4" />
          </button>

          {activePreset && !activePreset.isBuiltIn && (
            <button
              type="button"
              onClick={() => void deleteCustomPreset(activePreset.id)}
              title="Delete custom preset"
              aria-label="Delete custom preset"
              className="p-1.5 rounded bg-[#181818] text-rose-400 hover:bg-rose-500/20"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {savingOpen && (
          <form onSubmit={handleSavePreset} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Preset name..."
              className="flex-1 px-2.5 py-1 rounded bg-[#181818] text-xs text-white outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded bg-[var(--accent)] text-black text-xs font-bold"
            >
              Save
            </button>
          </form>
        )}

        {/* Preamp */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono-tabular text-[var(--text-secondary)]">
            <span>Preamp</span>
            <span>{preampDb > 0 ? `+${preampDb}` : preampDb} dB</span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            value={preampDb}
            onChange={(e) => setPreampDb(Number(e.target.value))}
            aria-label="EQ Preamp gain"
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </div>

        {/* 5 Band Sliders */}
        <div className="grid grid-cols-5 gap-2 pt-1">
          {BAND_LABELS.map((label, idx) => {
            const bandIdx = idx as 0 | 1 | 2 | 3 | 4;
            const val = bandGainsDb[bandIdx];
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                  {val > 0 ? `+${val}` : val}
                </span>
                <div className="h-24 flex items-center justify-center">
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => setBandGain(bandIdx, Number(e.target.value))}
                    aria-label={`${label} EQ band`}
                    style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    className="h-24 w-4 accent-[var(--accent)] cursor-pointer"
                  />
                </div>
                <span className="text-[10px] font-mono-tabular text-white">{label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Speed & Vibe Modes */}
      <section className="p-3.5 rounded-lg bg-[#242424] space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white">Speed &amp; Vibe FX</span>
          <span className="font-mono-tabular text-[var(--accent)] font-bold">
            {playbackRate.toFixed(2)}x
          </span>
        </div>

        <input
          type="range"
          min={0.5}
          max={2}
          step={0.02}
          value={playbackRate}
          onChange={(e) => setPlaybackRate(Number(e.target.value))}
          aria-label="Playback speed"
          className="w-full accent-[var(--accent)] cursor-pointer"
        />

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['normal', 'Normal'],
              ['slowed_reverb', 'Slowed + Reverb'],
              ['nightcore', 'Nightcore'],
            ] as [VibeMode, string][]
          ).map(([mode, title]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setVibeMode(mode)}
              className={`py-1.5 px-1 rounded text-[10px] font-bold transition-colors ${
                vibeMode === mode
                  ? 'bg-[var(--accent)] text-black'
                  : 'bg-[#181818] text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {title}
            </button>
          ))}
        </div>
      </section>

      {/* Crossfade */}
      <section className="p-3.5 rounded-lg bg-[#242424] space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-white">Crossfade</span>
          <span className="font-mono-tabular text-[var(--accent)] font-bold">{crossfadeSec}s</span>
        </div>
        <input
          type="range"
          min={0}
          max={12}
          step={1}
          value={crossfadeSec}
          onChange={(e) => setCrossfadeSec(Number(e.target.value))}
          aria-label="Crossfade seconds"
          className="w-full accent-[var(--accent)] cursor-pointer"
        />
      </section>

      {/* A-B Loop */}
      <section className="p-3.5 rounded-lg bg-[#242424] space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <Repeat className="w-3.5 h-3.5 text-[var(--accent)]" />
            A–B Section Loop
          </span>
          {abLoop.active && (
            <span className="text-[10px] font-mono-tabular text-[var(--accent)] font-bold">
              {formatDuration(abLoop.pointASec ?? 0)} → {formatDuration(abLoop.pointBSec ?? 0)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setAbPointA(currentTimeSec)}
            className="py-1.5 rounded bg-[#181818] hover:bg-[#333] text-xs font-semibold text-white"
          >
            Set A {abLoop.pointASec !== null ? `(${formatDuration(abLoop.pointASec)})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setAbPointB(currentTimeSec)}
            className="py-1.5 rounded bg-[#181818] hover:bg-[#333] text-xs font-semibold text-white"
          >
            Set B {abLoop.pointBSec !== null ? `(${formatDuration(abLoop.pointBSec)})` : ''}
          </button>
          <button
            type="button"
            onClick={clearAbLoop}
            className="py-1.5 rounded bg-[#181818] hover:bg-rose-500/20 text-xs font-semibold text-[var(--text-secondary)] hover:text-white"
          >
            Clear
          </button>
        </div>
      </section>

      {/* Sleep Timer Quick Chips */}
      <section className="p-3.5 rounded-lg bg-[#242424] space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <Timer className="w-3.5 h-3.5 text-[var(--accent)]" />
            Sleep Timer
          </span>
          {sleepTimer.active && (
            <button
              type="button"
              onClick={cancelSleepTimer}
              className="text-[10px] font-bold text-rose-400 hover:underline"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[5, 15, 30, 60].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => startSleepTimer('duration', min)}
              className={`py-1.5 rounded text-xs font-mono-tabular font-semibold ${
                sleepTimer.active && sleepTimer.totalMinutes === min
                  ? 'bg-[var(--accent)] text-black'
                  : 'bg-[#181818] text-white hover:bg-[#333]'
              }`}
            >
              {min}m
            </button>
          ))}
        </div>

        <div className="text-[11px] text-[var(--text-muted)]">
          Engine: {playbackRouter.getActiveEngine() === 'engineB' ? 'YouTube Embed' : 'Web Audio DSP'}
        </div>
      </section>
    </div>
  );
};
