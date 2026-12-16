import type { ListeningEvent, SourceType, Track } from '../types/music';

export type StatsTimeframe = '7d' | '30d' | 'all';

export interface TopTrackStat {
  track: Track;
  listenedSec: number;
  plays: number;
}

export interface TopArtistStat {
  artist: string;
  listenedSec: number;
  plays: number;
  trackCount: number;
}

export interface SourceMixStat {
  sourceType: SourceType;
  label: string;
  listenedSec: number;
  percentage: number;
}

export interface ListeningStatsSummary {
  timeframe: StatsTimeframe;
  totalListenedSec: number;
  totalPlays: number;
  streakDays: number;
  uniqueArtists: number;
  uniqueTracks: number;
  topTracks: TopTrackStat[];
  topArtists: TopArtistStat[];
  hourlyBucketsSec: number[]; // length 24 (00..23)
  sourceMix: SourceMixStat[];
}

const SOURCE_LABELS: Record<SourceType, string> = {
  local: 'Offline Vault',
  audius: 'Audius',
  archive: 'Open CC Archive',
  itunes_preview: 'Charts Preview',
  youtube: 'YouTube',
};

function getCutoffMs(timeframe: StatsTimeframe, now: number): number {
  if (timeframe === '7d') return now - 7 * 24 * 60 * 60 * 1000;
  if (timeframe === '30d') return now - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

function toLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeStreakDays(events: ListeningEvent[], now = Date.now()): number {
  if (events.length === 0) return 0;
  const activeDays = new Set(events.map((e) => toLocalDayKey(e.startedAt)));

  const dayMs = 24 * 60 * 60 * 1000;
  const todayKey = toLocalDayKey(now);
  const yesterdayKey = toLocalDayKey(now - dayMs);

  let cursorMs = activeDays.has(todayKey)
    ? now
    : activeDays.has(yesterdayKey)
      ? now - dayMs
      : -1;

  if (cursorMs < 0) return 0;

  let streak = 0;
  while (activeDays.has(toLocalDayKey(cursorMs))) {
    streak++;
    cursorMs -= dayMs;
  }
  return streak;
}

export function computeListeningStats(
  events: ListeningEvent[],
  tracksById: Record<string, Track>,
  timeframe: StatsTimeframe,
  now = Date.now()
): ListeningStatsSummary {
  const cutoff = getCutoffMs(timeframe, now);
  const filtered = events.filter((e) => e.startedAt >= cutoff);

  const trackAgg = new Map<string, { sec: number; plays: number }>();
  const artistAgg = new Map<string, { sec: number; plays: number; trackIds: Set<string> }>();
  const sourceAgg = new Map<SourceType, number>();
  const hourlyBucketsSec = new Array<number>(24).fill(0);

  let totalListenedSec = 0;
  let totalPlays = 0;

  for (const ev of filtered) {
    const sec = Math.max(0, ev.listenedSec);
    totalListenedSec += sec;
    if (ev.completed) totalPlays++;

    const hour = new Date(ev.startedAt).getHours();
    if (hour >= 0 && hour < 24) {
      hourlyBucketsSec[hour] += sec;
    }

    sourceAgg.set(ev.sourceType, (sourceAgg.get(ev.sourceType) ?? 0) + sec);

    const tEntry = trackAgg.get(ev.trackId) ?? { sec: 0, plays: 0 };
    tEntry.sec += sec;
    if (ev.completed) tEntry.plays += 1;
    trackAgg.set(ev.trackId, tEntry);

    const track = tracksById[ev.trackId];
    if (track) {
      const artistName = track.artist.trim() || 'Unknown Artist';
      const aEntry = artistAgg.get(artistName) ?? { sec: 0, plays: 0, trackIds: new Set<string>() };
      aEntry.sec += sec;
      if (ev.completed) aEntry.plays += 1;
      aEntry.trackIds.add(track.id);
      artistAgg.set(artistName, aEntry);
    }
  }

  const topTracks: TopTrackStat[] = Array.from(trackAgg.entries())
    .map(([trackId, stat]) => {
      const track = tracksById[trackId];
      if (!track) return null;
      return {
        track,
        listenedSec: stat.sec,
        plays: stat.plays > 0 ? stat.plays : Math.max(1, track.playCount),
      };
    })
    .filter((item): item is TopTrackStat => Boolean(item))
    .sort((a, b) => b.listenedSec - a.listenedSec || b.plays - a.plays)
    .slice(0, 10);

  const topArtists: TopArtistStat[] = Array.from(artistAgg.entries())
    .map(([artist, stat]) => ({
      artist,
      listenedSec: stat.sec,
      plays: stat.plays,
      trackCount: stat.trackIds.size,
    }))
    .sort((a, b) => b.listenedSec - a.listenedSec || b.plays - a.plays)
    .slice(0, 8);

  const totalForSource = totalListenedSec > 0 ? totalListenedSec : 1;
  const sourceMix: SourceMixStat[] = Array.from(sourceAgg.entries())
    .filter(([, sec]) => sec > 0)
    .map(([sourceType, sec]) => ({
      sourceType,
      label: SOURCE_LABELS[sourceType] ?? sourceType,
      listenedSec: sec,
      percentage: Math.round((sec / totalForSource) * 100),
    }))
    .sort((a, b) => b.listenedSec - a.listenedSec);

  return {
    timeframe,
    totalListenedSec,
    totalPlays,
    streakDays: computeStreakDays(events, now),
    uniqueArtists: artistAgg.size,
    uniqueTracks: trackAgg.size,
    topTracks,
    topArtists,
    hourlyBucketsSec,
    sourceMix,
  };
}
