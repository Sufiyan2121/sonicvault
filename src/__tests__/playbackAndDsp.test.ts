import { beforeEach, describe, expect, it } from 'vitest';
import { computeEqualPowerGains, dbToGain } from '../audio/AudioContextManager';
import { computeNextTrackStep, computePreviousTrackStep } from '../audio/PlaybackRouter';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { pickRandomTrackId, usePlayerStore } from '../stores/usePlayerStore';

describe('Phase 4: Web Audio DSP Math, Queue Stepper & Audio FX Store', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  it('computes equal-power crossfade gains maintaining constant power', () => {
    const start = computeEqualPowerGains(0);
    expect(start.outgoing).toBeCloseTo(1, 5);
    expect(start.incoming).toBeCloseTo(0, 5);

    const mid = computeEqualPowerGains(0.5);
    expect(mid.outgoing ** 2 + mid.incoming ** 2).toBeCloseTo(1, 5);

    const end = computeEqualPowerGains(1);
    expect(end.outgoing).toBeCloseTo(0, 5);
    expect(end.incoming).toBeCloseTo(1, 5);

    expect(dbToGain(0)).toBeCloseTo(1, 5);
    expect(dbToGain(6)).toBeGreaterThan(1.9);
    expect(dbToGain(-6)).toBeLessThan(0.51);
  });

  it('resolves next track with priority queue, Repeat One, and Repeat All rules', () => {
    // Priority queue beats normal queue unless Repeat One auto-loops
    const prio = computeNextTrackStep({
      priorityQueueIds: ['p1'],
      activeQueueIds: ['a', 'b', 'c'],
      currentIndex: 0,
      currentTrackId: 'a',
      repeatMode: 'off',
    });
    expect(prio).toEqual({ trackId: 'p1', nextIndex: 0, consumedPriority: true });

    // Repeat One loops automatically on track end, but skips when user clicks Next manually
    const autoRepeatOne = computeNextTrackStep({
      priorityQueueIds: ['p1'],
      activeQueueIds: ['a', 'b'],
      currentIndex: 0,
      currentTrackId: 'a',
      repeatMode: 'one',
      manualSkip: false,
    });
    expect(autoRepeatOne).toEqual({ trackId: 'a', nextIndex: 0, consumedPriority: false });

    const manualSkipRepeatOne = computeNextTrackStep({
      priorityQueueIds: [],
      activeQueueIds: ['a', 'b'],
      currentIndex: 0,
      currentTrackId: 'a',
      repeatMode: 'one',
      manualSkip: true,
    });
    expect(manualSkipRepeatOne).toEqual({ trackId: 'b', nextIndex: 1, consumedPriority: false });

    // Wrap around on Repeat All vs stop on Repeat Off
    expect(
      computeNextTrackStep({
        priorityQueueIds: [],
        activeQueueIds: ['a', 'b'],
        currentIndex: 1,
        currentTrackId: 'b',
        repeatMode: 'all',
      })
    ).toEqual({ trackId: 'a', nextIndex: 0, consumedPriority: false });

    expect(
      computeNextTrackStep({
        priorityQueueIds: [],
        activeQueueIds: ['a', 'b'],
        currentIndex: 1,
        currentTrackId: 'b',
        repeatMode: 'off',
      })
    ).toEqual({ trackId: null, nextIndex: 1, consumedPriority: false });
  });

  it('restarts track after 3 seconds on Previous and wraps under Repeat All', () => {
    expect(
      computePreviousTrackStep({
        activeQueueIds: ['a', 'b', 'c'],
        currentIndex: 1,
        currentTimeSec: 5.2,
        repeatMode: 'off',
      })
    ).toEqual({ restartCurrent: true, trackId: 'b', prevIndex: 1 });

    expect(
      computePreviousTrackStep({
        activeQueueIds: ['a', 'b', 'c'],
        currentIndex: 1,
        currentTimeSec: 1.5,
        repeatMode: 'off',
      })
    ).toEqual({ restartCurrent: false, trackId: 'a', prevIndex: 0 });

    expect(
      computePreviousTrackStep({
        activeQueueIds: ['a', 'b', 'c'],
        currentIndex: 0,
        currentTimeSec: 0.5,
        repeatMode: 'all',
      })
    ).toEqual({ restartCurrent: false, trackId: 'c', prevIndex: 2 });
  });

  it('manages EQ presets, custom presets, Vibe FX speeds, and Sleep Timer', async () => {
    const fx = useAudioFxStore.getState();

    fx.setVibeMode('slowed_reverb');
    expect(useAudioFxStore.getState().playbackRate).toBe(0.84);

    fx.setVibeMode('nightcore');
    expect(useAudioFxStore.getState().playbackRate).toBe(1.22);

    fx.setBandGain(0, 7);
    const saved = await useAudioFxStore.getState().saveCustomPreset('My Bass');
    expect(saved.bandGainsDb[0]).toBe(7);
    expect(useAudioFxStore.getState().activePresetId).toBe(saved.id);

    // Built-in cannot be deleted, custom can
    await useAudioFxStore.getState().deleteCustomPreset('eq-flat');
    expect(useAudioFxStore.getState().presets.some((p) => p.id === 'eq-flat')).toBe(true);

    await useAudioFxStore.getState().deleteCustomPreset(saved.id);
    expect(useAudioFxStore.getState().presets.some((p) => p.id === saved.id)).toBe(false);

    useAudioFxStore.getState().startSleepTimer('duration', 15);
    expect(useAudioFxStore.getState().sleepTimer.active).toBe(true);
    useAudioFxStore.getState().cancelSleepTimer();
    expect(useAudioFxStore.getState().sleepTimer.active).toBe(false);
  });

  it('startShuffledQueue picks a random track (avoiding current) and reshuffles on repeated clicks', () => {
    const queue = ['t1', 't2', 't3', 't4', 't5'];

    // Verify pickRandomTrackId avoids the active track when multiple options exist
    for (let i = 0; i < 15; i += 1) {
      const picked = pickRandomTrackId(queue, 't1');
      expect(picked).not.toBe('t1');
      expect(queue).toContain(picked);
    }

    const firstStart = usePlayerStore.getState().startShuffledQueue(queue, 'smart');
    expect(queue).toContain(firstStart);
    expect(usePlayerStore.getState().shuffleMode).toBe('smart');
    expect(usePlayerStore.getState().currentTrackId).toBe(firstStart);
    expect(usePlayerStore.getState().activeQueueIds[0]).toBe(firstStart);
    expect(new Set(usePlayerStore.getState().activeQueueIds)).toEqual(new Set(queue));

    const secondStart = usePlayerStore.getState().startShuffledQueue(queue, 'smart');
    expect(secondStart).not.toBe(firstStart);
    expect(usePlayerStore.getState().currentTrackId).toBe(secondStart);
    expect(usePlayerStore.getState().activeQueueIds[0]).toBe(secondStart);
  });
});
