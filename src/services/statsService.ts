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

export interface WrappedAura {
  title: string;
  subtitle: string;
  colors: [string, string];
  traits: [string, string, string];
}

export interface WrappedReport {
  yearLabel: string;
  timeframe: StatsTimeframe;
  stats: ListeningStatsSummary;
  hasData: boolean;
  totalMinutes: number;
  totalHours: number;
  funComparison: string;
  topTrack: TopTrackStat | null;
  topArtist: TopArtistStat | null;
  topArtistSharePct: number;
  topArtistFanTier: string;
  peakHour: number;
  peakHourLabel: string;
  timeOfDayLabel: string;
  topGenre: string;
  aura: WrappedAura;
  soundTown: string;
}

const IGNORED_WRAPPED_GENRES = new Set(['', 'unknown', 'youtube', 'single', 'local', 'audius']);

function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12:00 AM';
  if (h < 12) return `${h}:00 AM`;
  if (h === 12) return '12:00 PM';
  return `${h - 12}:00 PM`;
}

function getFunTimeComparison(totalMinutes: number): string {
  if (totalMinutes >= 600) return 'A full intercontinental flight worth of music';
  if (totalMinutes >= 240) return 'Enough to drive nonstop from Mumbai to Pune & back';
  if (totalMinutes >= 120) return 'Longer than a full-length feature film';
  if (totalMinutes >= 45) return 'A complete high-energy workout session';
  if (totalMinutes >= 10) return 'A solid daily commute soundtrack';
  return 'Just warming up your SonicVault speakers';
}

export function buildWrappedReport(
  events: ListeningEvent[],
  tracksById: Record<string, Track>,
  timeframe: StatsTimeframe = 'all',
  now = Date.now()
): WrappedReport {
  let stats = computeListeningStats(events, tracksById, timeframe, now);

  // Graceful fallback: if history log is thin but synced tracks carry playCounts, surface them
  if (stats.topTracks.length === 0) {
    const playedTracks = Object.values(tracksById)
      .filter((t) => t.playCount > 0)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 10);

    if (playedTracks.length > 0) {
      const topTracks: TopTrackStat[] = playedTracks.map((track) => ({
        track,
        listenedSec: Math.max(60, (track.durationSec || 180) * track.playCount),
        plays: track.playCount,
      }));
      const artistMap = new Map<string, { sec: number; plays: number; trackIds: Set<string> }>();
      let estTotalSec = 0;
      let estPlays = 0;
      for (const item of topTracks) {
        estTotalSec += item.listenedSec;
        estPlays += item.plays;
        const name = item.track.artist.trim() || 'Unknown Artist';
        const cur = artistMap.get(name) ?? { sec: 0, plays: 0, trackIds: new Set<string>() };
        cur.sec += item.listenedSec;
        cur.plays += item.plays;
        cur.trackIds.add(item.track.id);
        artistMap.set(name, cur);
      }
      const topArtists: TopArtistStat[] = Array.from(artistMap.entries())
        .map(([artist, s]) => ({
          artist,
          listenedSec: s.sec,
          plays: s.plays,
          trackCount: s.trackIds.size,
        }))
        .sort((a, b) => b.listenedSec - a.listenedSec)
        .slice(0, 8);

      stats = {
        ...stats,
        totalListenedSec: estTotalSec,
        totalPlays: estPlays,
        uniqueArtists: artistMap.size,
        uniqueTracks: topTracks.length,
        topTracks,
        topArtists,
      };
    }
  }

  const totalMinutes = Math.max(stats.totalPlays > 0 ? 1 : 0, Math.round(stats.totalListenedSec / 60));
  const totalHours = Number((stats.totalListenedSec / 3600).toFixed(1));
  const topTrack = stats.topTracks[0] ?? null;
  const topArtist = stats.topArtists[0] ?? null;

  const topArtistSharePct =
    topArtist && stats.totalListenedSec > 0
      ? Math.min(100, Math.round((topArtist.listenedSec / stats.totalListenedSec) * 100))
      : 0;

  const topArtistFanTier =
    topArtistSharePct >= 45
      ? 'Top 0.5% Superfan'
      : topArtistSharePct >= 25
        ? 'Top 2% Fan'
        : 'Devoted Listener';

  let peakHour = 21;
  let peakHourVal = -1;
  stats.hourlyBucketsSec.forEach((sec, hour) => {
    if (sec > peakHourVal) {
      peakHourVal = sec;
      peakHour = hour;
    }
  });
  if (peakHourVal <= 0) peakHour = new Date(now).getHours();

  const timeOfDayLabel =
    peakHour >= 22 || peakHour < 5
      ? 'Late-Night Owls'
      : peakHour < 11
        ? 'Morning Risers'
        : peakHour < 17
          ? 'Afternoon Cruisers'
          : 'Golden Hour Listeners';

  const genreCounts = new Map<string, number>();
  for (const item of stats.topTracks) {
    const g = item.track.genre?.trim() ?? '';
    if (!IGNORED_WRAPPED_GENRES.has(g.toLowerCase())) {
      genreCounts.set(g, (genreCounts.get(g) ?? 0) + item.listenedSec);
    }
  }
  const topGenre =
    Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Multi-Genre';

  const replayRatio =
    topTrack && stats.totalListenedSec > 0 ? topTrack.listenedSec / stats.totalListenedSec : 0;

  let aura: WrappedAura;
  let soundTown: string;

  if (peakHour >= 22 || peakHour < 5) {
    aura = {
      title: 'Midnight Nocturne',
      subtitle: 'You come alive when the city goes quiet — moody hooks and late-night replays.',
      colors: ['#7c3aed', '#06b6d4'],
      traits: ['Nocturnal', 'Deep Focus', 'Unfiltered'],
    };
    soundTown = 'Chandigarh Afterhours';
  } else if (peakHour >= 5 && peakHour < 11) {
    aura = {
      title: 'Golden Hour Risers',
      subtitle: 'Fresh mornings powered by crisp melodies, clean beats, and momentum.',
      colors: ['#f59e0b', '#fb7185'],
      traits: ['Energizing', 'Crisp', 'Upbeat'],
    };
    soundTown = 'Mumbai Marine Drive';
  } else if (replayRatio >= 0.35) {
    aura = {
      title: 'Obsessed Purist',
      subtitle: 'When a track hits right, you keep it on lock until every bar feels like home.',
      colors: ['#1db954', '#a3e635'],
      traits: ['Loyal', 'On Repeat', 'Selective'],
    };
    soundTown = 'Toronto Velvet Studio';
  } else if (stats.uniqueArtists >= 8) {
    aura = {
      title: 'Sonic Explorer',
      subtitle: 'Always crate-digging across YouTube, Audius, and your Vault for fresh heat.',
      colors: ['#ec4899', '#6366f1'],
      traits: ['Curious', 'Cross-Genre', 'Bold'],
    };
    soundTown = 'Tokyo Shibuya Crate';
  } else {
    aura = {
      title: 'Main Character Vibe',
      subtitle: 'Balanced rotation built for headphones, road trips, and locked-in sessions.',
      colors: ['#1db954', '#8b5cf6'],
      traits: ['Versatile', 'Rhythmic', 'In the Zone'],
    };
    soundTown = 'London Underground FM';
  }

  return {
    yearLabel: String(new Date(now).getFullYear()),
    timeframe,
    stats,
    hasData: stats.topTracks.length > 0,
    totalMinutes,
    totalHours,
    funComparison: getFunTimeComparison(totalMinutes),
    topTrack,
    topArtist,
    topArtistSharePct,
    topArtistFanTier,
    peakHour,
    peakHourLabel: formatHourLabel(peakHour),
    timeOfDayLabel,
    topGenre,
    aura,
    soundTown,
  };
}
