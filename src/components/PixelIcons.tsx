import type { CategoryId } from '../types/game';

interface IconProps {
  className?: string;
}

/* Hand-authored geometric pixel SVGs (crispEdges, zero emojis) */

export function BrandCrosshairIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="7" y="1" width="2" height="3" fill="currentColor" />
      <rect x="7" y="12" width="2" height="3" fill="currentColor" />
      <rect x="1" y="7" width="3" height="2" fill="currentColor" />
      <rect x="12" y="7" width="3" height="2" fill="currentColor" />
      <rect x="4" y="4" width="8" height="1" fill="currentColor" />
      <rect x="4" y="11" width="8" height="1" fill="currentColor" />
      <rect x="4" y="5" width="1" height="6" fill="currentColor" />
      <rect x="11" y="5" width="1" height="6" fill="currentColor" />
      <rect x="7" y="7" width="2" height="2" fill="var(--cat-accent)" />
    </svg>
  );
}

export function HelpPixelIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="2" width="6" height="2" fill="currentColor" />
      <rect x="3" y="4" width="2" height="1" fill="currentColor" />
      <rect x="7" y="4" width="2" height="2" fill="currentColor" />
      <rect x="5" y="6" width="2" height="2" fill="currentColor" />
      <rect x="5" y="9" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function SoundPixelIcon({
  muted,
  className = 'w-4 h-4',
}: IconProps & { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="1" y="4" width="2" height="4" fill="currentColor" />
      <rect x="3" y="3" width="2" height="6" fill="currentColor" />
      <rect x="5" y="2" width="2" height="8" fill="currentColor" />
      {muted ? (
        <>
          <rect x="8" y="4" width="1" height="1" fill="var(--state-wrong)" />
          <rect x="10" y="4" width="1" height="1" fill="var(--state-wrong)" />
          <rect x="9" y="5" width="1" height="2" fill="var(--state-wrong)" />
          <rect x="8" y="7" width="1" height="1" fill="var(--state-wrong)" />
          <rect x="10" y="7" width="1" height="1" fill="var(--state-wrong)" />
        </>
      ) : (
        <>
          <rect x="8" y="4" width="1" height="4" fill="currentColor" />
          <rect x="10" y="3" width="1" height="6" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function CategoryPixelIcon({
  category,
  className = 'w-4 h-4',
}: IconProps & { category: CategoryId }) {
  if (category === 'geography') {
    return (
      <svg
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="5" y="2" width="2" height="2" fill="currentColor" />
        <rect x="4" y="4" width="4" height="2" fill="currentColor" />
        <rect x="2" y="6" width="8" height="2" fill="currentColor" />
        <rect x="1" y="8" width="10" height="2" fill="currentColor" />
      </svg>
    );
  }
  if (category === 'cinema') {
    return (
      <svg
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="1" y="2" width="10" height="2" fill="currentColor" />
        <rect x="2" y="2" width="1" height="2" fill="var(--bg-panel-solid)" />
        <rect x="5" y="2" width="1" height="2" fill="var(--bg-panel-solid)" />
        <rect x="8" y="2" width="1" height="2" fill="var(--bg-panel-solid)" />
        <rect x="1" y="5" width="10" height="5" fill="currentColor" />
      </svg>
    );
  }
  if (category === 'science') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="4" y="1" width="4" height="1" fill="currentColor" />
        <rect x="5" y="2" width="2" height="3" fill="currentColor" />
        <rect x="3" y="5" width="6" height="2" fill="currentColor" />
        <rect x="2" y="7" width="8" height="3" fill="currentColor" />
        <rect x="4" y="8" width="2" height="1" fill="var(--bg-panel-solid)" />
      </svg>
    );
  }
  if (category === 'wildlife') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="2" height="2" fill="currentColor" />
        <rect x="5" y="1" width="2" height="2" fill="currentColor" />
        <rect x="8" y="2" width="2" height="2" fill="currentColor" />
        <rect x="3" y="5" width="6" height="4" fill="currentColor" />
        <rect x="4" y="9" width="4" height="2" fill="currentColor" />
      </svg>
    );
  }
  if (category === 'landmarks') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="8" height="2" fill="currentColor" />
        <rect x="3" y="4" width="1" height="5" fill="currentColor" />
        <rect x="5" y="4" width="2" height="5" fill="currentColor" />
        <rect x="8" y="4" width="1" height="5" fill="currentColor" />
        <rect x="1" y="9" width="10" height="2" fill="currentColor" />
      </svg>
    );
  }
  if (category === 'gaming') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="1" y="4" width="10" height="5" fill="currentColor" />
        <rect x="3" y="5" width="1" height="3" fill="var(--bg-panel-solid)" />
        <rect x="2" y="6" width="3" height="1" fill="var(--bg-panel-solid)" />
        <rect x="8" y="5" width="1" height="1" fill="var(--bg-panel-solid)" />
        <rect x="9" y="7" width="1" height="1" fill="var(--bg-panel-solid)" />
      </svg>
    );
  }
  if (category === 'food') {
    return (
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="4" y="1" width="1" height="2" fill="currentColor" />
        <rect x="7" y="1" width="1" height="2" fill="currentColor" />
        <rect x="1" y="5" width="10" height="2" fill="currentColor" />
        <rect x="2" y="7" width="8" height="2" fill="currentColor" />
        <rect x="4" y="9" width="4" height="1" fill="currentColor" />
      </svg>
    );
  }
  // history: hourglass
  return (
    <svg viewBox="0 0 12 12" shapeRendering="crispEdges" className={className} aria-hidden="true">
      <rect x="2" y="1" width="8" height="2" fill="currentColor" />
      <rect x="3" y="3" width="6" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="3" y="7" width="6" height="2" fill="currentColor" />
      <rect x="2" y="9" width="8" height="2" fill="currentColor" />
    </svg>
  );
}

export function DirectionPixelIcon({
  direction,
  className = 'w-3 h-3',
}: IconProps & { direction: 'high' | 'low' | 'exact' }) {
  if (direction === 'exact') {
    return (
      <svg
        viewBox="0 0 10 10"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="4" y="1" width="2" height="8" fill="currentColor" />
        <rect x="1" y="4" width="8" height="2" fill="currentColor" />
        <rect x="3" y="3" width="4" height="4" fill="currentColor" />
      </svg>
    );
  }
  if (direction === 'high') {
    return (
      <svg
        viewBox="0 0 10 10"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="4" y="2" width="2" height="2" fill="currentColor" />
        <rect x="3" y="4" width="4" height="2" fill="currentColor" />
        <rect x="1" y="6" width="8" height="2" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="1" y="2" width="8" height="2" fill="currentColor" />
      <rect x="3" y="4" width="4" height="2" fill="currentColor" />
      <rect x="4" y="6" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function BoltPixelIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 10 12"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="5" y="1" width="3" height="2" fill="currentColor" />
      <rect x="3" y="3" width="4" height="2" fill="currentColor" />
      <rect x="2" y="5" width="6" height="2" fill="currentColor" />
      <rect x="4" y="7" width="3" height="2" fill="currentColor" />
      <rect x="3" y="9" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function BullseyePixelIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="4" y="1" width="4" height="1" fill="currentColor" />
      <rect x="4" y="10" width="4" height="1" fill="currentColor" />
      <rect x="1" y="4" width="1" height="4" fill="currentColor" />
      <rect x="10" y="4" width="1" height="4" fill="currentColor" />
      <rect x="2" y="2" width="2" height="2" fill="currentColor" />
      <rect x="8" y="2" width="2" height="2" fill="currentColor" />
      <rect x="2" y="8" width="2" height="2" fill="currentColor" />
      <rect x="8" y="8" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
    </svg>
  );
}

export function ResetPixelIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="2" width="6" height="2" fill="currentColor" />
      <rect x="2" y="4" width="2" height="4" fill="currentColor" />
      <rect x="3" y="8" width="6" height="2" fill="currentColor" />
      <rect x="8" y="6" width="2" height="2" fill="currentColor" />
      <rect x="7" y="1" width="2" height="1" fill="currentColor" />
      <rect x="9" y="2" width="1" height="2" fill="currentColor" />
      <rect x="7" y="4" width="2" height="1" fill="currentColor" />
    </svg>
  );
}

/* Bold geometric pixel-art hero emblem above prompt (inspired by roughly.is) */
export function CategoryHeroEmblem({
  category,
  className = 'w-12 h-12 sm:w-14 sm:h-14',
}: IconProps & { category: CategoryId }) {
  if (category === 'geography') {
    return (
      <svg
        viewBox="0 0 24 24"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        {/* Stepped twin peaks */}
        <rect x="11" y="6" width="2" height="2" fill="var(--cat-accent)" />
        <rect x="10" y="8" width="4" height="2" fill="var(--cat-accent)" />
        <rect x="8" y="10" width="8" height="3" fill="var(--text-primary)" />
        <rect x="6" y="13" width="12" height="3" fill="var(--text-primary)" />
        <rect x="5" y="16" width="14" height="3" fill="var(--text-secondary)" />
      </svg>
    );
  }
  if (category === 'cinema') {
    return (
      <svg
        viewBox="0 0 24 24"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        {/* Retro pixel clapperboard */}
        <rect x="5" y="6" width="14" height="3" fill="var(--cat-accent)" />
        <rect x="7" y="6" width="2" height="3" fill="var(--bg-panel-solid)" />
        <rect x="11" y="6" width="2" height="3" fill="var(--bg-panel-solid)" />
        <rect x="15" y="6" width="2" height="3" fill="var(--bg-panel-solid)" />
        <rect x="5" y="10" width="14" height="8" fill="var(--text-primary)" />
        <rect x="8" y="12" width="8" height="1" fill="var(--bg-panel-solid)" />
        <rect x="8" y="15" width="5" height="1" fill="var(--bg-panel-solid)" />
      </svg>
    );
  }
  if (category === 'science') {
    return (
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="9" y="5" width="6" height="2" fill="var(--text-primary)" />
        <rect x="10" y="7" width="4" height="4" fill="var(--text-primary)" />
        <rect x="8" y="11" width="8" height="2" fill="var(--text-primary)" />
        <rect x="6" y="13" width="12" height="5" fill="var(--cat-accent)" />
        <rect x="9" y="14" width="2" height="2" fill="var(--bg-panel-solid)" />
        <rect x="14" y="15" width="1" height="1" fill="var(--bg-panel-solid)" />
      </svg>
    );
  }
  if (category === 'wildlife') {
    return (
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="6" y="7" width="3" height="3" fill="var(--cat-accent)" />
        <rect x="10" y="5" width="4" height="3" fill="var(--cat-accent)" />
        <rect x="15" y="7" width="3" height="3" fill="var(--cat-accent)" />
        <rect x="7" y="11" width="10" height="5" fill="var(--text-primary)" />
        <rect x="9" y="16" width="6" height="2" fill="var(--text-secondary)" />
      </svg>
    );
  }
  if (category === 'landmarks') {
    return (
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="10" y="5" width="4" height="2" fill="var(--cat-accent)" />
        <rect x="6" y="7" width="12" height="2" fill="var(--cat-accent)" />
        <rect x="7" y="9" width="2" height="7" fill="var(--text-primary)" />
        <rect x="11" y="9" width="2" height="7" fill="var(--text-primary)" />
        <rect x="15" y="9" width="2" height="7" fill="var(--text-primary)" />
        <rect x="5" y="16" width="14" height="2" fill="var(--text-secondary)" />
      </svg>
    );
  }
  if (category === 'gaming') {
    return (
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="5" y="8" width="14" height="8" fill="var(--text-primary)" />
        <rect x="8" y="10" width="2" height="4" fill="var(--bg-panel-solid)" />
        <rect x="7" y="11" width="4" height="2" fill="var(--bg-panel-solid)" />
        <rect x="14" y="10" width="2" height="2" fill="var(--cat-accent)" />
        <rect x="16" y="12" width="2" height="2" fill="var(--cat-accent)" />
      </svg>
    );
  }
  if (category === 'food') {
    return (
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
        <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
        <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
        <rect x="9" y="6" width="1" height="3" fill="var(--cat-accent)" />
        <rect x="14" y="6" width="1" height="3" fill="var(--cat-accent)" />
        <rect x="5" y="11" width="14" height="3" fill="var(--text-primary)" />
        <rect x="7" y="14" width="10" height="3" fill="var(--cat-accent)" />
        <rect x="9" y="17" width="6" height="1" fill="var(--text-secondary)" />
      </svg>
    );
  }
  // history: pixel hourglass
  return (
    <svg viewBox="0 0 24 24" shapeRendering="crispEdges" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" fill="var(--bg-panel-solid)" />
      <rect x="2" y="2" width="20" height="2" fill="var(--border-strong)" />
      <rect x="2" y="20" width="20" height="2" fill="var(--border-strong)" />
      <rect x="2" y="4" width="2" height="16" fill="var(--border-strong)" />
      <rect x="20" y="4" width="2" height="16" fill="var(--border-strong)" />
      <rect x="7" y="6" width="10" height="2" fill="var(--text-primary)" />
      <rect x="8" y="8" width="8" height="2" fill="var(--cat-accent)" />
      <rect x="10" y="10" width="4" height="4" fill="var(--cat-accent)" />
      <rect x="8" y="14" width="8" height="2" fill="var(--text-primary)" />
      <rect x="7" y="16" width="10" height="2" fill="var(--text-primary)" />
    </svg>
  );
}
