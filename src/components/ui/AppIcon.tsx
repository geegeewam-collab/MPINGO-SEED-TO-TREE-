import type { ReactNode } from 'react';

/**
 * App-icon tile: vibrant gradient squircle, soft gloss, bold custom glyph.
 * Alive: slow idle float (staggered per icon) + glyph animates on card hover
 * (parent needs the `group` class). Reduced-motion is handled globally in globals.css.
 */

const STYLES: Record<string, { bg: string; glow: string; glyph: ReactNode }> = {
  // Seed with two leaves — gathering from the source tree
  collect: {
    bg: 'linear-gradient(145deg,#FFC14A 0%,#FF8A2A 55%,#F2562B 100%)',
    glow: 'rgba(255,138,42,.45)',
    glyph: (
      <g className="origin-bottom transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" style={{ transformBox: 'fill-box' }}>
        <path d="M12 21V11" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M12 12C12 7.5 8.8 5 4.5 5c0 4.3 2.6 7 7.5 7Z" fill="#fff" />
        <path d="M12 10c0-4 2.9-6.2 7-6.2 0 4-2.5 6.2-7 6.2Z" fill="#fff" fillOpacity=".72" />
      </g>
    ),
  },
  // Pot with a seedling — nursery
  grow: {
    bg: 'linear-gradient(145deg,#B6F25A 0%,#4FCB4A 55%,#12A05A 100%)',
    glow: 'rgba(79,203,74,.45)',
    glyph: (
      <g>
        <g className="origin-bottom transition-transform duration-300 group-hover:scale-125" style={{ transformBox: 'fill-box' }}>
          <path d="M12 14V8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12 9.5C12 6 9.5 4.3 6.3 4.3c0 3.3 2 5.2 5.7 5.2Z" fill="#fff" />
          <path d="M12 8c0-3 2.2-4.8 5.5-4.8 0 3-2 4.8-5.5 4.8Z" fill="#fff" fillOpacity=".72" />
        </g>
        <path d="M5.5 14.5h13l-1.4 6a1.5 1.5 0 0 1-1.46 1.1H8.36a1.5 1.5 0 0 1-1.46-1.1l-1.4-6Z" fill="#0B5D34" fillOpacity=".85" />
      </g>
    ),
  },
  // Tree — planting
  plant: {
    bg: 'linear-gradient(145deg,#3EE6B8 0%,#12B48A 55%,#0A7F6E 100%)',
    glow: 'rgba(18,180,138,.45)',
    glyph: (
      <g className="origin-bottom transition-transform duration-300 group-hover:scale-110" style={{ transformBox: 'fill-box' }}>
        <circle cx="12" cy="8.5" r="5.2" fill="#fff" />
        <circle cx="7.6" cy="12" r="3.4" fill="#fff" fillOpacity=".8" />
        <circle cx="16.4" cy="12" r="3.4" fill="#fff" fillOpacity=".8" />
        <path d="M12 12v9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    ),
  },
  // Linked nodes — people and network
  connect: {
    bg: 'linear-gradient(145deg,#6FA8FF 0%,#4F5CF0 55%,#8A3FE0 100%)',
    glow: 'rgba(95,92,240,.45)',
    glyph: (
      <g className="origin-center transition-transform duration-500 group-hover:rotate-[24deg]" style={{ transformBox: 'fill-box' }}>
        <path d="M12 6.5 6.5 16.5M12 6.5l5.5 10M6.5 16.5h11" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeOpacity=".8" />
        <circle cx="12" cy="6" r="3" fill="#fff" />
        <circle cx="6" cy="17" r="3" fill="#fff" />
        <circle cx="18" cy="17" r="3" fill="#fff" />
      </g>
    ),
  },
};

export function AppIcon({ slug, index = 0, size = 64, floating = true }: { slug: string; index?: number; size?: number; floating?: boolean }) {
  const s = STYLES[slug];
  if (!s) return null;
  const delay = `${index * -1.3}s`;
  return (
    <div
      className={`relative shrink-0 transition-transform duration-300 group-hover:scale-110 ${floating ? 'app-icon-float' : ''}`}
      style={{ width: size, height: size, animationDelay: delay }}
    >
      {/* ground shadow: counter-moves so it stays put while the icon rises, shrinking and fading */}
      {floating ? (
        <div
          className="app-icon-shadow pointer-events-none absolute inset-x-[10%] -bottom-3 h-4 rounded-[50%] bg-black/55 blur-md"
          style={{ animationDelay: delay }}
          aria-hidden="true"
        />
      ) : null}
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[24%] shadow-[0_1px_0_rgba(255,255,255,.55)_inset,0_-6px_12px_rgba(0,0,0,.14)_inset]"
        style={{ background: s.bg, boxShadow: `0 1px 0 rgba(255,255,255,.55) inset, 0 -6px 12px rgba(0,0,0,.14) inset, 0 ${size * 0.22}px ${size * 0.5}px -${size * 0.12}px ${s.glow}` }}
      >
        {/* gloss */}
        <div className="pointer-events-none absolute -left-1/4 -top-1/2 h-full w-[150%] rotate-[-18deg] bg-gradient-to-b from-white/35 to-transparent" aria-hidden="true" />
        <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} className="relative drop-shadow-[0_2px_3px_rgba(0,0,0,.18)]" aria-hidden="true">
          {s.glyph}
        </svg>
      </div>
    </div>
  );
}
