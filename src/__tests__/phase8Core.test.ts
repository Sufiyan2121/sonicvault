import { beforeEach, describe, expect, it } from 'vitest';
import { computeEqualPowerGains } from '../audio/AudioContextManager';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { usePlayerStore } from '../stores/usePlayerStore';
import { parseLrcTimestamps } from '../utils/lrcParser';

describe('Phase 8: Core Queue Shuffle, LRC & Crossfade Edge Cases', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  it('pins the currently playing track at index 0 when enabling shuffle and restores original order cleanly', () => {
    usePlayerStore.setState({
      originalQueueIds: ['t1', 't2', 't3', 't4', 't5'],
      activeQueueIds: ['t1', 't2', 't3', 't4', 't5'],
      currentIndex: 2,
      currentTrackId: 't3',
      shuffleMode: 'off',
    });

    usePlayerStore.getState().toggleShuffle();
    const shuffled = usePlayerStore.getState();
    expect(shuffled.shuffleMode).toBe('standard');
    expect(shuffled.activeQueueIds[0]).toBe('t3');
    expect(shuffled.currentIndex).toBe(0);
    expect(new Set(shuffled.activeQueueIds)).toEqual(new Set(['t1', 't2', 't3', 't4', 't5']));

    // Toggling off restores original order and index
    usePlayerStore.getState().toggleShuffle();
    const restored = usePlayerStore.getState();
    expect(restored.shuffleMode).toBe('off');
    expect(restored.activeQueueIds).toEqual(['t1', 't2', 't3', 't4', 't5']);
    expect(restored.currentIndex).toBe(2);

    // Enabling smart shuffle works from off
    usePlayerStore.getState().toggleShuffle(true);
    expect(usePlayerStore.getState().shuffleMode).toBe('smart');
  });

  it('clamps equal-power crossfade bounds outside [0, 1]', () => {
    expect(computeEqualPowerGains(-0.5)).toEqual(computeEqualPowerGains(0));
    expect(computeEqualPowerGains(1.5)).toEqual(computeEqualPowerGains(1));
  });

  it('parses multi-timestamp LRC lines sorted chronologically', () => {
    const parsed = parseLrcTimestamps('[00:25.50][00:10.00]Chorus line\n[00:15.25]Bridge');
    expect(parsed.map((l) => l.timeSec)).toEqual([10, 15.25, 25.5]);
    expect(parsed[0].text).toBe('Chorus line');
    expect(parsed[2].text).toBe('Chorus line');
  });
});
