import { describe, expect, it } from 'vitest';
import type { Track } from '../types/music';
import {
  buildCleanSongQuery,
  buildCrossSourceLinks,
  decodeHtmlEntities,
  normalizeSongText,
  scoreTrackSimilarity,
} from '../utils/trackMatching';

function makeTrack(partial: Partial<Track> & Pick<Track, 'id' | 'sourceType' | 'title' | 'artist'>): Track {
  return {
    sourceId: partial.id,
    album: 'Single',
    genre: 'Pop',
    durationSec: 180,
    isOfflineReady: partial.sourceType === 'local',
    isLiked: false,
    playCount: 0,
    dateAdded: Date.now(),
    ...partial,
  };
}

describe('Cross-source YouTube <-> Audius song matching', () => {
  it('decodes YouTube HTML entities and cleans video suffixes cleanly', () => {
    expect(decodeHtmlEntities('On &amp; On &#39;Official&#39;')).toBe("On & On 'Official'");
    expect(
      normalizeSongText('Ashke (Music Video) Karan Aujla | Mxrci | Aujla Szn 1')
    ).toBe('ashke karan aujla');

    expect(
      buildCleanSongQuery({
        title: 'Ashke (Official Music Video) | Mxrci',
        artist: 'Karan Aujla',
      })
    ).toBe('ashke karan aujla');
  });

  it('links the same song across Audius and YouTube search results', () => {
    const audius = makeTrack({
      id: 'audius:1',
      sourceType: 'audius',
      title: 'Baila',
      artist: 'RIXX',
      streamUrl: 'https://discoveryprovider.audius.co/v1/tracks/1/stream',
    });
    const youtube = makeTrack({
      id: 'yt:abc123def45',
      sourceType: 'youtube',
      title: 'Baila - RIXX (Official Audio)',
      artist: 'RIXX Topic',
    });
    const unrelated = makeTrack({
      id: 'audius:2',
      sourceType: 'audius',
      title: 'Completely Different Song',
      artist: 'Someone Else',
    });

    expect(scoreTrackSimilarity(audius, youtube)).toBeGreaterThan(0.7);
    const linked = buildCrossSourceLinks('Baila', [unrelated, audius, youtube]);
    expect(linked).not.toBeNull();
    expect(linked?.primary.id).toBe('yt:abc123def45');
    expect(linked?.audius?.id).toBe('audius:1');
    expect(linked?.youtube?.id).toBe('yt:abc123def45');
  });

  it('prioritizes YouTube over unrelated Audius matches', () => {
    const audiusUnrelated = makeTrack({
      id: 'audius:crazy',
      sourceType: 'audius',
      title: 'Crazy',
      artist: 'Matthew Chaim',
    });
    const youtubeExact = makeTrack({
      id: 'yt:crazy4u',
      sourceType: 'youtube',
      title: 'Crazy4U (Official Video)',
      artist: 'Sony Music India',
    });

    const linked = buildCrossSourceLinks('crazy4u', [audiusUnrelated, youtubeExact]);
    expect(linked?.primary.id).toBe('yt:crazy4u');
    expect(linked?.youtube?.id).toBe('yt:crazy4u');
    expect(linked?.audius).toBeUndefined();
  });
});
