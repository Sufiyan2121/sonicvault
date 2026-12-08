import React from 'react';

interface SonicVaultLogoProps {
  className?: string;
}

/**
 * Original SonicVault emblem: chamfered vault octagon framing 4 asymmetric audio pulse bars.
 */
export const SonicVaultLogo: React.FC<SonicVaultLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <polygon
        points="18,4 46,4 60,18 60,46 46,60 18,60 4,46 4,18"
        fill="#121212"
        stroke="var(--accent)"
        strokeWidth="4.5"
      />
      <rect x="16" y="25" width="5.5" height="14" rx="2.75" fill="var(--accent)" />
      <rect x="25" y="16" width="5.5" height="30" rx="2.75" fill="var(--accent)" />
      <rect x="34" y="21" width="5.5" height="27" rx="2.75" fill="var(--accent)" />
      <rect x="43" y="18" width="5.5" height="22" rx="2.75" fill="var(--accent)" />
    </svg>
  );
};
