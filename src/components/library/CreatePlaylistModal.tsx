import React, { useEffect, useState } from 'react';
import { ListPlus, X } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';

interface CreatePlaylistModalProps {
  open: boolean;
  initialTrackIds?: string[];
  onClose: () => void;
}

export const CreatePlaylistModal: React.FC<CreatePlaylistModalProps> = ({
  open,
  initialTrackIds = [],
  onClose,
}) => {
  const playlists = useLibraryStore((s) => s.playlists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const navigate = useUiStore((s) => s.navigate);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (open) {
      const num = playlists.filter((p) => !p.isSmart).length + 1;
      setName(`My Playlist #${num}`);
      setDescription('');
    }
  }, [open, playlists]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await createPlaylist(name, description, initialTrackIds);
    useToastStore.getState().pushToast(`Created "${created.name}"`, 'success');
    onClose();
    navigate('playlist', created.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Playlist"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleCreate}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-[#282828] border border-white/10 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-lg font-extrabold text-white">
            <ListPlus className="w-5 h-5 text-[var(--accent)]" />
            <span>Create Playlist</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="sv-playlist-name"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
            >
              Playlist Name
            </label>
            <input
              id="sv-playlist-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add an optional description..."
              className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-white resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-bold text-white hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-6 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
};
