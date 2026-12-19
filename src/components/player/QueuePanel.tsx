import React from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Disc3, GripVertical, ListPlus, Sparkles, Trash2, X } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import { normalizeArtworkUrl, useTrackArtworkUrl } from '../../utils/artworkCache';

interface SortableQueueRowProps {
  sortableId: string;
  track: Track;
  onPlay: () => void;
  onRemove: () => void;
}

const SortableQueueRow: React.FC<SortableQueueRowProps> = ({
  sortableId,
  track,
  onPlay,
  onRemove,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: sortableId,
  });
  const artUrl = useTrackArtworkUrl(track.id, track.artworkUrl);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="group flex items-center gap-2 p-1.5 rounded-md hover:bg-[#242424] transition-colors"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${track.title}`}
        className="p-1 text-[var(--text-muted)] hover:text-white cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onPlay}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
      >
        <div className="w-9 h-9 rounded bg-[#181818] flex items-center justify-center shrink-0 overflow-hidden">
          {artUrl ? (
            <img src={artUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <Disc3 className="w-4 h-4 text-[var(--text-secondary)]" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-white truncate">{track.title}</div>
          <div className="text-[11px] text-[var(--text-secondary)] truncate">{track.artist}</div>
        </div>
      </button>

      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${track.title} from queue`}
        className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-secondary)] hover:text-white transition-opacity"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const QueuePanel: React.FC = () => {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const priorityQueueIds = usePlayerStore((s) => s.priorityQueueIds);
  const activeQueueIds = usePlayerStore((s) => s.activeQueueIds);
  const smartRecommendedIds = usePlayerStore((s) => s.smartRecommendedIds);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const removeFromPriorityQueue = usePlayerStore((s) => s.removeFromPriorityQueue);
  const reorderPriorityQueue = usePlayerStore((s) => s.reorderPriorityQueue);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const autoVibeEnabled = useSettingsStore((s) => s.settings.autoPlaySimilarVibe ?? true);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const tracksById = useLibraryStore((s) => s.tracksById);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const navigate = useUiStore((s) => s.navigate);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const currentTrack = currentTrackId ? tracksById[currentTrackId] : undefined;
  const currentArtUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);

  const upcomingContextIds =
    currentIndex >= 0 ? activeQueueIds.slice(currentIndex + 1, currentIndex + 30) : [];

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = Number(String(active.id).split(':')[1]);
    const newIdx = Number(String(over.id).split(':')[1]);
    if (Number.isInteger(oldIdx) && Number.isInteger(newIdx)) {
      reorderPriorityQueue(oldIdx, newIdx);
    }
  };

  const handleSaveQueueAsPlaylist = async () => {
    const allIds = [
      ...(currentTrackId ? [currentTrackId] : []),
      ...priorityQueueIds,
      ...upcomingContextIds,
    ].filter((id) => Boolean(tracksById[id]));

    if (allIds.length === 0) return;
    const pl = await createPlaylist('Saved Queue', 'Saved from Up Next queue', allIds);
    useToastStore.getState().pushToast(`Saved "${pl.name}" (${allIds.length} tracks)`, 'success');
    navigate('playlist', pl.id);
  };

  const sortableIds = priorityQueueIds.map((_, idx) => `pq:${idx}`);

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void handleSaveQueueAsPlaylist()}
          disabled={!currentTrack && priorityQueueIds.length === 0 && upcomingContextIds.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#242424] hover:bg-[#303030] text-[11px] font-semibold text-white disabled:opacity-40"
        >
          <ListPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Save Queue</span>
        </button>

        <button
          type="button"
          onClick={() => void updateSettings({ autoPlaySimilarVibe: !autoVibeEnabled })}
          title="Automatically queue same-vibe & similar artist songs next"
          aria-pressed={autoVibeEnabled}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
            autoVibeEnabled
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-[#242424] text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>Auto Vibe</span>
        </button>

        <button
          type="button"
          onClick={clearQueue}
          disabled={priorityQueueIds.length === 0 && activeQueueIds.length === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#242424] hover:bg-rose-500/20 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-white disabled:opacity-40"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear</span>
        </button>
      </div>

      {/* Now Playing */}
      {currentTrack && (
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">Now playing</div>
          <div className="p-2.5 rounded-md bg-[#242424] flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-[#121212] flex items-center justify-center shrink-0 overflow-hidden">
              {currentArtUrl ? (
                <img src={currentArtUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <Disc3 className="w-5 h-5 text-[var(--accent)]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--accent)] truncate">
                {currentTrack.title}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {currentTrack.artist}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Priority Queue (Drag Reorderable) */}
      {priorityQueueIds.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-secondary)]">Next in queue</div>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-0.5">
                {priorityQueueIds.map((id, idx) => {
                  const track = tracksById[id];
                  if (!track) return null;
                  return (
                    <SortableQueueRow
                      key={`pq:${idx}:${id}`}
                      sortableId={`pq:${idx}`}
                      track={track}
                      onPlay={() => {
                        removeFromPriorityQueue(idx);
                        void playbackRouter.playTrackById(track.id);
                      }}
                      onRemove={() => removeFromPriorityQueue(idx)}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* Context Queue */}
      <div className="space-y-1.5">
        <div className="text-xs font-bold text-[var(--text-secondary)]">Next up</div>
        {upcomingContextIds.length > 0 ? (
          <div className="space-y-1">
            {upcomingContextIds.map((id, idx) => {
              const track = tracksById[id];
              if (!track) return null;
              return (
                <button
                  key={`${id}:${idx}`}
                  type="button"
                  onClick={() => void playbackRouter.playQueueSelection(activeQueueIds, track.id)}
                  className="w-full flex items-center gap-2.5 p-1.5 rounded-md hover:bg-[#242424] text-left transition-colors"
                >
                  <div className="w-9 h-9 rounded bg-[#181818] flex items-center justify-center shrink-0 overflow-hidden">
                    {track.artworkUrl ? (
                      <img
                        src={normalizeArtworkUrl(track.artworkUrl)}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Disc3 className="w-4 h-4 text-[var(--text-secondary)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium text-white truncate">{track.title}</span>
                      {smartRecommendedIds.includes(track.id) && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[9px] font-bold shrink-0">
                          <Sparkles className="w-2.5 h-2.5" />
                          SMART
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {track.artist}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-lg bg-[#181818] text-xs text-[var(--text-secondary)]">
            No upcoming tracks. Play any song with Auto Vibe on or add tracks to queue.
          </div>
        )}
      </div>
    </div>
  );
};
