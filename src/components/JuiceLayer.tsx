import type { CSSProperties } from 'react';
import type { JuiceEvent } from '../types/game';

interface JuiceLayerProps {
  event: JuiceEvent | null;
}

const WIN_PARTICLES: Array<{ dx: string; dy: string; size: number }> = [
  { dx: '-64px', dy: '-52px', size: 6 },
  { dx: '66px', dy: '-48px', size: 6 },
  { dx: '-82px', dy: '-12px', size: 5 },
  { dx: '84px', dy: '-16px', size: 5 },
  { dx: '-42px', dy: '-74px', size: 5 },
  { dx: '44px', dy: '-70px', size: 5 },
  { dx: '-56px', dy: '34px', size: 4 },
  { dx: '58px', dy: '32px', size: 4 },
  { dx: '0px', dy: '-82px', size: 6 },
  { dx: '-24px', dy: '48px', size: 4 },
  { dx: '26px', dy: '46px', size: 4 },
];

const MISS_SHARDS: Array<{ dx: string; dy: string; size: number }> = [
  { dx: '-46px', dy: '56px', size: 5 },
  { dx: '-18px', dy: '68px', size: 6 },
  { dx: '16px', dy: '64px', size: 6 },
  { dx: '48px', dy: '54px', size: 5 },
  { dx: '-68px', dy: '38px', size: 4 },
  { dx: '68px', dy: '40px', size: 4 },
];

export function JuiceLayer({ event }: JuiceLayerProps) {
  if (!event) return null;

  const isPositive =
    event.kind === 'bullseye' || event.kind === 'win' || event.kind === 'good';
  const isMiss = event.kind === 'miss';
  const accentColor =
    event.kind === 'bullseye'
      ? 'var(--tier-bullseye)'
      : isPositive
        ? 'var(--state-correct)'
        : 'var(--state-wrong)';

  const vignetteStyle: CSSProperties =
    event.kind === 'bullseye'
      ? {
          boxShadow: 'inset 0 0 70px rgba(244, 201, 70, 0.36)',
        }
      : event.kind === 'win'
        ? {
            boxShadow: 'inset 0 0 70px rgba(72, 214, 120, 0.32)',
          }
        : isMiss
          ? {
              boxShadow: 'inset 0 0 70px rgba(232, 82, 82, 0.34)',
            }
          : {};

  return (
    <div
      key={event.id}
      className="fixed inset-0 z-40 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Brief edge vignette flash */}
      {(event.kind === 'bullseye' || event.kind === 'win' || isMiss) && (
        <div
          className="absolute inset-0 animate-screen-flash"
          style={vignetteStyle}
        />
      )}

      {/* Center particle origin */}
      <div className="absolute left-1/2 top-[38%]">
        {(event.kind === 'bullseye' || event.kind === 'win') &&
          WIN_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="absolute block animate-pixel-particle"
              style={
                {
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor:
                    idx % 2 === 0 ? accentColor : 'var(--cat-accent)',
                  '--px-dx': p.dx,
                  '--px-dy': p.dy,
                } as CSSProperties
              }
            />
          ))}

        {isMiss &&
          MISS_SHARDS.map((p, idx) => (
            <span
              key={idx}
              className="absolute block animate-pixel-particle"
              style={
                {
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  backgroundColor: 'var(--state-wrong)',
                  '--px-dx': p.dx,
                  '--px-dy': p.dy,
                } as CSSProperties
              }
            />
          ))}

        {/* Floating arcade popup */}
        <div
          className={`absolute left-0 px-2.5 py-1 text-xs tracking-wider whitespace-nowrap border-2 border-black/80 ${
            isMiss ? 'animate-float-down' : 'animate-float-up'
          }`}
          style={{
            backgroundColor: accentColor,
            color: '#10100D',
          }}
        >
          {event.label}
        </div>
      </div>
    </div>
  );
}
