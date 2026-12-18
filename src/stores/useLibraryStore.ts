import { create } from 'zustand';
import { repos } from '../db/repositories';
import { notifyLocalDataChanged } from '../services/syncEvents';
import type { Playlist, Track } from '../types/music';

interface LibraryState {
  tracksById: Record<string, Track>;
  trackOrder: string[];
  playlists: Playlist[];
  selectedTrackIds: string[];

  hydrateLibrary: (tracks: Track[], playlists: Playlist[]) => void;
  upsertTracks: (tracks: Track[]) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  toggleLikeTrack: (trackId: string) => Promise<void>;

  createPlaylist: (name: string, description?: string, initialTrackIds?: string[]) => Promise<Playlist>;
  renamePlaylist: (playlistId: string, name: string, description?: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  togglePinPlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, index: number) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;

  toggleTrackSelection: (trackId: string) => void;
  clearTrackSelection: () => void;
  getPlaylistTrackIds: (playlistId: string) => string[];
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracksById: {},
  trackOrder: [],
  playlists: [],
  selectedTrackIds: [],

  hydrateLibrary: (tracks, playlists) => {
    const byId: Record<string, Track> = {};
    const order: string[] = [];
    for (const track of tracks) {
      byId[track.id] = track;
      order.push(track.id);
    }
    const sortedPlaylists = [...playlists].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.isSmart !== b.isSmart) return a.isSmart ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    set({ tracksById: byId, trackOrder: order, playlists: sortedPlaylists });
  },

  upsertTracks: async (tracks) => {
    if (tracks.length === 0) return;
    await repos.tracks.bulkUpsert(tracks);
    await repos.tombstones.bulkRemove(tracks.map((t) => `track:${t.id}`));
    set((state) => {
      const nextMap = { ...state.tracksById };
      const existingOrder = new Set(state.trackOrder);
      const additions: string[] = [];
      for (const track of tracks) {
        nextMap[track.id] = track;
        if (!existingOrder.has(track.id)) {
          additions.push(track.id);
        }
      }
      return {
        tracksById: nextMap,
        trackOrder: [...additions, ...state.trackOrder],
      };
    });
    notifyLocalDataChanged();
  },

  deleteTrack: async (trackId) => {
    await repos.tracks.remove(trackId);
    await repos.tombstones.put({
      key: `track:${trackId}`,
      entityType: 'track',
      entityId: trackId,
      deletedAt: Date.now(),
    });
    set((state) => {
      const nextMap = { ...state.tracksById };
      delete nextMap[trackId];
      return {
        tracksById: nextMap,
        trackOrder: state.trackOrder.filter((id) => id !== trackId),
        selectedTrackIds: state.selectedTrackIds.filter((id) => id !== trackId),
        playlists: state.playlists.map((pl) =>
          pl.isSmart
            ? pl
            : { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
        ),
      };
    });
    notifyLocalDataChanged();
  },

  toggleLikeTrack: async (trackId) => {
    const target = get().tracksById[trackId];
    if (!target) return;
    const nextLiked = !target.isLiked;
    await repos.tracks.update(trackId, { isLiked: nextLiked });
    set((state) => ({
      tracksById: {
        ...state.tracksById,
        [trackId]: { ...target, isLiked: nextLiked },
      },
    }));
    notifyLocalDataChanged();
  },

  createPlaylist: async (name, description = '', initialTrackIds = []) => {
    const now = Date.now();
    const playlist: Playlist = {
      id: `pl-${crypto.randomUUID()}`,
      name: name.trim() || 'Untitled Playlist',
      description: description.trim(),
      coverMode: initialTrackIds.length >= 4 ? 'mosaic' : 'gradient',
      gradient: 'from-[#1db954] to-[#121212]',
      trackIds: initialTrackIds,
      isPinned: false,
      isSmart: false,
      createdAt: now,
      updatedAt: now,
    };
    await repos.playlists.put(playlist);
    await repos.tombstones.remove(`playlist:${playlist.id}`);
    set((state) => ({ playlists: [...state.playlists, playlist] }));
    notifyLocalDataChanged();
    return playlist;
  },

  renamePlaylist: async (playlistId, name, description) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || pl.isSmart) return;
    const updatedAt = Date.now();
    const cleanName = name.trim() || pl.name;
    const cleanDesc = description !== undefined ? description.trim() : pl.description;
    await repos.playlists.update(playlistId, { name: cleanName, description: cleanDesc, updatedAt });
    set((state) => ({
      playlists: state.playlists.map((p) =>
        p.id === playlistId ? { ...p, name: cleanName, description: cleanDesc, updatedAt } : p
      ),
    }));
    notifyLocalDataChanged();
  },

  deletePlaylist: async (playlistId) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || pl.isSmart) return;
    await repos.playlists.remove(playlistId);
    await repos.tombstones.put({
      key: `playlist:${playlistId}`,
      entityType: 'playlist',
      entityId: playlistId,
      deletedAt: Date.now(),
    });
    set((state) => ({
      playlists: state.playlists.filter((p) => p.id !== playlistId),
    }));
    notifyLocalDataChanged();
  },

  togglePinPlaylist: async (playlistId) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl) return;
    const nextPinned = !pl.isPinned;
    await repos.playlists.update(playlistId, { isPinned: nextPinned, updatedAt: Date.now() });
    set((state) => ({
      playlists: state.playlists
        .map((p) => (p.id === playlistId ? { ...p, isPinned: nextPinned } : p))
        .sort((a, b) => (a.isPinned === b.isPinned ? 0 : a.isPinned ? -1 : 1)),
    }));
    notifyLocalDataChanged();
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || pl.isSmart) return;
    const nextIds = [...pl.trackIds, trackId];
    const updatedAt = Date.now();
    await repos.playlists.update(playlistId, { trackIds: nextIds, updatedAt });
    set((state) => ({
      playlists: state.playlists.map((p) =>
        p.id === playlistId ? { ...p, trackIds: nextIds, updatedAt } : p
      ),
    }));
    notifyLocalDataChanged();
  },

  removeTrackFromPlaylist: async (playlistId, index) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || pl.isSmart) return;
    const nextIds = pl.trackIds.filter((_, idx) => idx !== index);
    const updatedAt = Date.now();
    await repos.playlists.update(playlistId, { trackIds: nextIds, updatedAt });
    set((state) => ({
      playlists: state.playlists.map((p) =>
        p.id === playlistId ? { ...p, trackIds: nextIds, updatedAt } : p
      ),
    }));
    notifyLocalDataChanged();
  },

  reorderPlaylistTracks: async (playlistId, fromIndex, toIndex) => {
    const pl = get().playlists.find((p) => p.id === playlistId);
    if (!pl || pl.isSmart) return;
    const nextIds = [...pl.trackIds];
    const [moved] = nextIds.splice(fromIndex, 1);
    if (moved === undefined) return;
    nextIds.splice(toIndex, 0, moved);
    const updatedAt = Date.now();
    await repos.playlists.update(playlistId, { trackIds: nextIds, updatedAt });
    set((state) => ({
      playlists: state.playlists.map((p) =>
        p.id === playlistId ? { ...p, trackIds: nextIds, updatedAt } : p
      ),
    }));
    notifyLocalDataChanged();
  },

  toggleTrackSelection: (trackId) =>
    set((state) => ({
      selectedTrackIds: state.selectedTrackIds.includes(trackId)
        ? state.selectedTrackIds.filter((id) => id !== trackId)
        : [...state.selectedTrackIds, trackId],
    })),

  clearTrackSelection: () => set({ selectedTrackIds: [] }),

  getPlaylistTrackIds: (playlistId) => {
    const { tracksById, trackOrder, playlists } = get();
    const allTracks = trackOrder.map((id) => tracksById[id]).filter(Boolean);

    if (playlistId === 'liked-songs') {
      return allTracks.filter((t) => t.isLiked).map((t) => t.id);
    }
    if (playlistId === 'offline-ready') {
      return allTracks.filter((t) => t.isOfflineReady).map((t) => t.id);
    }
    if (playlistId === 'recently-played') {
      return allTracks
        .filter((t) => typeof t.lastPlayedAt === 'number' && t.lastPlayedAt > 0)
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
        .slice(0, 50)
        .map((t) => t.id);
    }
    if (playlistId === 'heavy-rotation') {
      return allTracks
        .filter((t) => t.playCount > 0)
        .sort((a, b) => b.playCount - a.playCount)
        .slice(0, 50)
        .map((t) => t.id);
    }

    const custom = playlists.find((p) => p.id === playlistId);
    return custom ? custom.trackIds.filter((id) => Boolean(tracksById[id])) : [];
  },
}));
