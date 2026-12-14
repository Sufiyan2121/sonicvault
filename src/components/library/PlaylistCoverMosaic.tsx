import React from 'react';
import { Disc3 } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { getVariantForPlaylistId, SonicArtwork } from '../common/SonicArtwork';

const MosaicCell: React.FC<{ trackId: string }> = ({ trackId }) => {
  const track = useLibraryStore((s) => s.tracksById[trackId]);
  const url = useTrackArtworkUrl(trackId, track?.artworkUrl);
  if (!url) {
    return (
      <div className="w-full h-full bg-[#242424] flex items-center justify-center">
        <Disc3 className="w-4 h-4 text-[var(--text-muted)]" />
      </div>
    );
  }
  return <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />;
};

interface PlaylistCoverMosaicProps {
  playlistId: string;
  name: string;
  isSmart?: boolean;
  trackIds: string[];
  overrideArtUrls?: string[];
  size?: 'xs' | 'sm' | 'md' | 'lg';
  sublabel?: string;
  className?: string;
}

export const PlaylistCoverMosaic: React.FC<PlaylistCoverMosaicProps> = ({
  playlistId,
  name,
  isSmart = false,
  trackIds,
  overrideArtUrls,
  size = 'lg',
  sublabel,
  className = '',
}) => {
  const tracksById = useLibraryStore((s) => s.tracksById);

  // Liked Songs retains Spotify's iconic purple heart badge
  if (playlistId === 'liked-songs') {
    return (
      <SonicArtwork
        variant="liked"
        label={name}
        sublabel={sublabel ?? 'COLLECTION'}
        size={size}
        className={className}
      />
    );
  }

  // Prefer explicit live artwork URLs when provided (e.g. Global Charts / Audius discovery)
  const cleanOverrideUrls = (overrideArtUrls ?? []).filter(Boolean);
  if (cleanOverrideUrls.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden bg-[#181818] ${className}`}>
        {cleanOverrideUrls.slice(0, 4).map((url, idx) => (
          <img key={`${url}:${idx}`} src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
        ))}
      </div>
    );
  }
  if (cleanOverrideUrls.length >= 1) {
    return (
      <div className={`overflow-hidden bg-[#181818] ${className}`}>
        <img src={cleanOverrideUrls[0]} alt="" loading="lazy" className="w-full h-full object-cover" />
      </div>
    );
  }

  // Resolve real track artwork from tracksById (supports local ID3 blobs & remote covers)
  const artIds = trackIds
    .filter((id) => {
      const t = tracksById[id];
      if (!t) return false;
      return Boolean(t.artworkUrl || t.dominantColor || t.sourceType === 'local');
    })
    .slice(0, 4);

  if (artIds.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden bg-[#181818] ${className}`}>
        {artIds.map((id, idx) => (
          <MosaicCell key={`${id}:${idx}`} trackId={id} />
        ))}
      </div>
    );
  }

  if (artIds.length >= 1) {
    return (
      <div className={`overflow-hidden bg-[#181818] ${className}`}>
        <MosaicCell trackId={artIds[0]} />
      </div>
    );
  }

  return (
    <SonicArtwork
      variant={getVariantForPlaylistId(playlistId)}
      label={name}
      sublabel={sublabel ?? (isSmart ? 'SMART MIX' : 'PLAYLIST')}
      size={size}
      className={className}
    />
  );
};
