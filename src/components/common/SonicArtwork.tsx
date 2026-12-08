import React from 'react';
import { Disc3, Globe, HardDriveDownload, Heart, History, Repeat, Sparkles } from 'lucide-react';

export type CoverVariant =
  | 'liked'
  | 'vault'
  | 'charts'
  | 'recent'
  | 'repeat'
  | 'mix-emerald'
  | 'mix-amber'
  | 'mix-indigo'
  | 'mix-rose'
  | 'mix-violet';

interface SonicArtworkProps {
  variant: CoverVariant;
  label?: string;
  sublabel?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const VARIANT_STYLES: Record<
  CoverVariant,
  { bg: string; accentBar: string; icon: React.ComponentType<{ className?: string }> }
> = {
  liked: {
    bg: 'from-[#450af5] via-[#6b3df2] to-[#c4efd9]',
    accentBar: 'bg-white/80',
    icon: Heart,
  },
  vault: {
    bg: 'from-[#065f46] via-[#047857] to-[#1ed760]',
    accentBar: 'bg-[#1ed760]',
    icon: HardDriveDownload,
  },
  charts: {
    bg: 'from-[#1e3264] via-[#1d5b6e] to-[#27856a]',
    accentBar: 'bg-[#5eead4]',
    icon: Globe,
  },
  recent: {
    bg: 'from-[#5b21b6] via-[#7e22ce] to-[#282828]',
    accentBar: 'bg-[#d8b4fe]',
    icon: History,
  },
  repeat: {
    bg: 'from-[#ba5d07] via-[#d9381e] to-[#e8115b]',
    accentBar: 'bg-[#fdba74]',
    icon: Repeat,
  },
  'mix-emerald': {
    bg: 'from-[#064e3b] via-[#0f766e] to-[#10b981]',
    accentBar: 'bg-[#1ed760]',
    icon: Disc3,
  },
  'mix-amber': {
    bg: 'from-[#78350f] via-[#b45309] to-[#f59e0b]',
    accentBar: 'bg-[#fcd34d]',
    icon: Sparkles,
  },
  'mix-indigo': {
    bg: 'from-[#1e1b4b] via-[#3730a3] to-[#6366f1]',
    accentBar: 'bg-[#a5b4fc]',
    icon: Disc3,
  },
  'mix-rose': {
    bg: 'from-[#881337] via-[#be123c] to-[#fb7185]',
    accentBar: 'bg-[#fda4af]',
    icon: Disc3,
  },
  'mix-violet': {
    bg: 'from-[#4c1d95] via-[#6d28d9] to-[#a855f7]',
    accentBar: 'bg-[#d8b4fe]',
    icon: Disc3,
  },
};

export function getVariantForPlaylistId(id: string): CoverVariant {
  if (id === 'liked-songs') return 'liked';
  if (id === 'offline-ready') return 'vault';
  if (id === 'global-top-50') return 'charts';
  if (id === 'recently-played') return 'recent';
  if (id === 'heavy-rotation') return 'repeat';
  return 'mix-emerald';
}

export const SonicArtwork: React.FC<SonicArtworkProps> = ({
  variant,
  label,
  sublabel,
  size = 'md',
  className = '',
}) => {
  const cfg = VARIANT_STYLES[variant];
  const Icon = cfg.icon;

  const iconSize =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'sm'
        ? 'w-6 h-6'
        : size === 'lg'
          ? 'w-14 h-14'
          : 'w-9 h-9';

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${cfg.bg} flex flex-col justify-between select-none ${className}`}
    >
      {/* Subtle geometric vinyl rings */}
      <div className="absolute -right-1/4 -top-1/4 w-3/4 h-3/4 rounded-full border border-white/15 pointer-events-none" />
      <div className="absolute -right-1/3 -top-1/3 w-full h-full rounded-full border border-white/10 pointer-events-none" />

      {size === 'xs' || size === 'sm' ? (
        <div className="w-full h-full flex items-center justify-center">
          <Icon className={`${iconSize} text-white ${variant === 'liked' ? 'fill-white' : ''}`} />
        </div>
      ) : (
        <>
          <div className="p-2.5 flex items-center justify-between">
            <span className={`w-1.5 h-5 rounded-full ${cfg.accentBar}`} />
            <Icon className="w-4 h-4 text-white/85" />
          </div>
          <div className="p-3 pt-0">
            {sublabel && (
              <div className="text-[9px] font-extrabold uppercase tracking-widest text-white/80">
                {sublabel}
              </div>
            )}
            {label && (
              <div className="text-sm font-extrabold tracking-tight text-white leading-tight line-clamp-2">
                {label}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
