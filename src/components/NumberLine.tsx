import { useMemo, type CSSProperties } from 'react';
import { METRIC_CONFIGS } from '../data/catalog';
import type { RoundSpec, ShotRecord } from '../types/game';
import {
  computeNumberLineLayout,
  type NumberLineInputPin,
} from '../utils/numberLineScale';
import { getTierColorVar } from './HudBar';

interface NumberLineProps {
  roundSpec: RoundSpec;
  shots: ShotRecord[];
  bestShotId?: string;
}

function getPinColor(tier: NumberLineInputPin['tier']): string {
  if (tier === 'optimal') return 'var(--cat-accent)';
  return getTierColorVar(tier);
}

/* Wide full-screen calibration scale — fixed height so placing shots never shifts the UI */
export function NumberLine({
  roundSpec,
  shots,
  bestShotId,
}: NumberLineProps) {
  const metric = METRIC_CONFIGS[roundSpec.metricId];

  const inputPins = useMemo<NumberLineInputPin[]>(() => {
    return shots
      .filter((s) => s.kind === 'guess' && s.value !== undefined)
      .map((s) => ({
        id: `shot-${s.shotIndex}`,
        label: s.entityName ?? '',
        valueLabel: metric.formatCompact(s.value!),
        value: s.value!,
        tier: s.tier,
        shotNumber: s.shotIndex + 1,
      }));
  }, [metric, shots]);

  const layout = useMemo(
    () =>
      computeNumberLineLayout(roundSpec.target, roundSpec.metricId, inputPins),
    [inputPins, roundSpec.metricId, roundSpec.target],
  );

  // Highlighted error-gap hatch connects Target (50%) to the best/latest shot
  const gapPin = useMemo(() => {
    if (bestShotId) {
      const best = layout.pins.find((p) => p.id === bestShotId);
      if (best) return best;
    }
    return layout.pins[layout.pins.length - 1] ?? null;
  }, [bestShotId, layout.pins]);

  const gapLeft = gapPin ? Math.min(50, gapPin.percent) : 50;
  const gapWidth = gapPin ? Math.abs(gapPin.percent - 50) : 0;
  const gapColor = gapPin ? getPinColor(gapPin.tier) : 'var(--cat-accent)';

  return (
    <div className="w-full pt-11 pb-12 px-1 sm:px-2">
      <div className="relative w-full h-[84px] sm:h-[94px] bg-[var(--bg-panel)] border-2 border-[var(--border-pixel)] shadow-[0_6px_0_rgba(0,0,0,0.48)] select-none">
        {/* Subtle segmented vertical tick grid */}
        {[12.5, 25, 37.5, 62.5, 75, 87.5].map((pct) => (
          <div
            key={pct}
            className="absolute top-0 bottom-0 w-px bg-[var(--border-pixel)]/55 pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        ))}

        {/* Subtle zone labels tucked cleanly near top edge */}
        <div className="hidden sm:flex absolute inset-x-0 top-1.5 items-center justify-between px-4 text-[11px] tracking-widest text-[var(--text-muted)]/55 pointer-events-none">
          <span>WAY LOW</span>
          <span>LOW</span>
          <span className="opacity-0">CENTER</span>
          <span>HIGH</span>
          <span>WAY HIGH</span>
        </div>

        {/* Yellow (+/-10%) sweet-spot zone */}
        <div
          className="absolute top-0 bottom-0 pointer-events-none"
          style={{
            left: `${50 - layout.yellowBandHalfPct}%`,
            width: `${layout.yellowBandHalfPct * 2}%`,
            backgroundColor: 'var(--tier-yellow-tint)',
          }}
        />

        {/* Emerald (+/-3%) sweet-spot zone */}
        <div
          className="absolute top-0 bottom-0 pointer-events-none"
          style={{
            left: `${50 - layout.emeraldBandHalfPct}%`,
            width: `${layout.emeraldBandHalfPct * 2}%`,
            backgroundColor: 'var(--tier-emerald-tint)',
          }}
        />

        {/* Hatched calibration error-gap between Target (50%) and best shot */}
        {gapPin && gapWidth > 0.6 && (
          <div
            key={`gap-${gapPin.id}-${gapPin.percent.toFixed(1)}`}
            className="absolute top-0 bottom-0 calibration-gap-hatch opacity-45 pointer-events-none animate-gap-sweep"
            style={
              {
                left: `${gapLeft}%`,
                width: `${gapWidth}%`,
                transformOrigin:
                  gapPin.percent >= 50 ? 'left center' : 'right center',
                '--gap-color': gapColor,
              } as CSSProperties
            }
          />
        )}

        {/* Center Target Needle (50%) + top pill callout */}
        <div
          className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 bg-[var(--cat-accent)] z-10 pointer-events-none"
          style={{ left: '50%' }}
        />
        <div
          className="absolute -top-8 -translate-x-1/2 px-2.5 py-0.5 text-[11px] tabular-nums tracking-wider whitespace-nowrap bg-[var(--cat-accent)] text-[var(--cat-accent-ink)] font-bold border border-black/70 z-20"
          style={{ left: '50%' }}
        >
          TARGET {metric.formatCompact(roundSpec.target)}
        </div>

        {/* Placed Shot Needles + Top/Bottom Staggered Callout Chips */}
        {layout.pins.map((pin) => {
          const color = getPinColor(pin.tier);
          const isTop = pin.lane === 'top';
          const alignTranslate =
            pin.align === 'left'
              ? 'translateX(-8%)'
              : pin.align === 'right'
                ? 'translateX(-92%)'
                : 'translateX(-50%)';

          const nearCenter = Math.abs(pin.percent - 50) < 15;
          const useBottom = nearCenter ? true : !isTop;
          const offsetPx =
            pin.level === 0 ? (useBottom ? 8 : 10) : useBottom ? 34 : 34;

          return (
            <div
              key={pin.id}
              className="absolute top-0 bottom-0 z-10 animate-needle-drop"
              style={{ left: `${pin.percent}%` }}
            >
              <div
                className="absolute -top-1 -bottom-1 w-[2px] -translate-x-1/2"
                style={{ backgroundColor: color }}
              />
              <div
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 border border-black"
                style={{ backgroundColor: color }}
              />
              <div
                className="absolute whitespace-nowrap px-1.5 py-0.5 bg-[var(--bg-panel-solid)] border text-[11px] leading-tight shadow-[0_3px_0_rgba(0,0,0,0.55)]"
                style={{
                  borderColor: color,
                  transform: alignTranslate,
                  ...(useBottom
                    ? { top: `calc(100% + ${offsetPx}px)` }
                    : { bottom: `calc(100% + ${offsetPx}px)` }),
                }}
              >
                <span className="text-[var(--text-primary)]">
                  {pin.shotNumber ? `#${pin.shotNumber} ` : ''}
                  {pin.label.length > 16
                    ? `${pin.label.slice(0, 15)}..`
                    : pin.label}
                </span>{' '}
                <span className="tabular-nums font-bold" style={{ color }}>
                  {pin.valueLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Scale Min / Max edge anchors */}
      <div className="flex items-center justify-between text-[11px] tabular-nums text-[var(--text-muted)] mt-1.5 px-0.5">
        <span>{layout.leftBoundLabel}</span>
        <span>{layout.rightBoundLabel}</span>
      </div>
    </div>
  );
}
