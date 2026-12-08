import React, { useEffect, useState } from 'react';
import { Disc3, ImagePlus, X } from 'lucide-react';
import { repos } from '../../db/repositories';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Track } from '../../types/music';
import { invalidateCachedArtworkUrl, useTrackArtworkUrl } from '../../utils/artworkCache';
import { processArtworkFile } from '../../utils/artworkColor';

interface MetadataEditorModalProps {
  track: Track | null;
  onClose: () => void;
}

export const MetadataEditorModal: React.FC<MetadataEditorModalProps> = ({ track, onClose }) => {
  const upsertTracks = useLibraryStore((s) => s.upsertTracks);
  const refreshQuota = useSettingsStore((s) => s.refreshQuota);
  const currentArtUrl = useTrackArtworkUrl(track?.id ?? null, track?.artworkUrl);

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [year, setYear] = useState('');
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album);
    setGenre(track.genre);
    setYear(track.year ? String(track.year) : '');
    setPendingCoverFile(null);
    setPreviewUrl(null);
  }, [track]);

  useEffect(() => {
    if (!pendingCoverFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingCoverFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingCoverFile]);

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let dominantColor = track.dominantColor;
      if (pendingCoverFile) {
        const processed = await processArtworkFile(pendingCoverFile);
        if (processed) {
          await repos.blobs.putArtwork({
            trackId: track.id,
            imageData: processed.imageData,
            dominantColor: processed.dominantColor,
            byteSize: processed.byteSize,
          });
          invalidateCachedArtworkUrl(track.id);
          dominantColor = processed.dominantColor;
        }
      }

      const parsedYear = year.trim() ? Number.parseInt(year.trim(), 10) : undefined;
      const updatedTrack: Track = {
        ...track,
        title: title.trim() || track.title,
        artist: artist.trim() || 'Unknown Artist',
        album: album.trim() || 'Local Vault',
        genre: genre.trim() || 'Unknown',
        year: Number.isFinite(parsedYear) ? parsedYear : undefined,
        dominantColor,
      };

      await upsertTracks([updatedTrack]);
      await refreshQuota();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const displayArt = previewUrl ?? currentArtUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit Track Metadata"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-[#282828] border border-white/10 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-white">Edit Track Details</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-5">
          {/* Cover Art Picker */}
          <label className="w-36 h-36 rounded-lg bg-[#181818] border border-white/10 flex flex-col items-center justify-center shrink-0 overflow-hidden relative group cursor-pointer self-center sm:self-start">
            {displayArt ? (
              <img src={displayArt} alt="" className="w-full h-full object-cover" />
            ) : (
              <Disc3 className="w-12 h-12 text-[var(--accent)]" />
            )}
            <span className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-xs font-semibold text-white transition-opacity">
              <ImagePlus className="w-5 h-5 mb-1" />
              Change Art
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setPendingCoverFile(e.target.files?.[0] ?? null)}
            />
          </label>

          {/* Metadata Fields */}
          <div className="flex-1 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Artist
              </label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Album
              </label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Genre
                </label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Year
                </label>
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#3e3e3e] text-sm text-white outline-none focus:ring-2 focus:ring-white font-mono-tabular"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-bold text-white hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2 rounded-full bg-white text-black text-xs font-bold hover:scale-105 transition-transform disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
};
