import { useState } from 'react';
import { sanitizeImageUrl, type VisualKey } from '../types/store';

interface ProductVisualProps {
  title: string;
  imageUrl: string;
  visualKey: VisualKey;
  className?: string;
}

export function ProductVisual({ title, imageUrl, visualKey, className = '' }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeImageUrl(imageUrl);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  if (visualKey === 'glaze_sampler') {
    return (
      <div className={`w-full h-full bg-[#EFEFEB] flex flex-col items-center justify-center p-6 ${className}`}>
        <svg viewBox="0 0 320 210" className="w-full h-full max-h-[220px]" role="img" aria-label={title}>
          <rect x="16" y="14" width="288" height="182" fill="#FFFFFF" stroke="#DFDFDA" strokeWidth="1.2" />
          <g transform="translate(36, 36)">
            <rect x="0" y="0" width="72" height="58" fill="#1F3A52" />
            <rect x="86" y="0" width="72" height="58" fill="#526270" />
            <rect x="172" y="0" width="72" height="58" fill="#C9CCC7" />
            <rect x="0" y="72" width="72" height="58" fill="#5B4636" />
            <rect x="86" y="72" width="72" height="58" fill="#9E9B92" />
            <rect x="172" y="72" width="72" height="58" fill="#E3E2DC" stroke="#CFCFC7" strokeWidth="1" />
          </g>
          <text x="36" y="182" fontFamily="IBM Plex Mono, monospace" fontSize="8" fill="#5C5C58" letterSpacing="1.2">
            GLAZE &amp; TEXTILE STUDY · 06 SAMPLES
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className={`w-full h-full bg-[#EFEFEB] flex items-center justify-center p-6 text-center ${className}`}>
      <div>
        <div className="w-10 h-px bg-[#1F3A52] mx-auto mb-3" />
        <p className="font-display text-lg text-[#1A1A19] leading-snug">{title}</p>
        <p className="text-xs text-[#787872] mt-1 font-mono">Kiln &amp; Loom Studio</p>
      </div>
    </div>
  );
}
