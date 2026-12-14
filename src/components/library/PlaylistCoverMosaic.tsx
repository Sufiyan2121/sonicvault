import React from 'react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { getVariantForPlaylistId, SonicArtwork } from '../common/SonicArtwork';

const MosaicCell: React.FC<{ trackId: string }> = ({ trackId }) => {
  const track = useLibraryStore((s) => s.tracksById[trackId]);
  const url = useTrackArtworkUrl(trackId, track?.artworkUrl);
  if (!url) {
    return <div className="w-full h-full bg-[#242424]" />;
  }
  return <img src={url} alt="" className="w-full h-full object-cover" />;
};

interface PlaylistCoverMosaicProps {
  playlistId: string;
  name: string;
  isSmart: boolean;
  trackIds: string[];
  className?: string;
}

export const PlaylistCoverMosaic: React.FC<PlaylistCoverMosaicProps> = ({
  playlistId,
  name,
  isSmart,
  trackIds,
  className = '',
}) => {
  const tracksById = useLibraryStore((s) => s.tracksById);
  const artIds = trackIds
    .filter((id) => {
      const t = tracksById[id];
      return Boolean(t?.artworkUrl || t?.dominantColor);
    })
    .slice(0, 4);

  if (!isSmart && artIds.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden bg-[#181818] ${className}`}>
        {artIds.map((id, idx) => (
          <MosaicCell key={`${id}:${idx}`} trackId={id} />
        ))}
      </div>
    );
  }

  return (
    <SonicArtwork
      variant={getVariantForPlaylistId(playlistId)}
      label={name}
      sublabel={isSmart ? 'SMART MIX' : 'PLAYLIST'}
      size="lg"
      className={className}
    />
  );
};
