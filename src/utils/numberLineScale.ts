import { METRIC_CONFIGS } from '../data/catalog';
import type { AccuracyTier, MetricConfig, MetricId } from '../types/game';

export interface NumberLineInputPin {
  id: string;
  label: string;
  valueLabel: string;
  value: number;
  tier: AccuracyTier | 'optimal';
  shotNumber?: number;
}

export interface PositionedPin extends NumberLineInputPin {
  percent: number; // 0..100 horizontal rail position (target = 50)
  lane: 'top' | 'bottom';
  level: 0 | 1; // vertical stagger depth within lane when tightly clustered
  align: 'left' | 'center' | 'right'; // prevents edge clipping on 320px viewports
}

export interface NumberLineLayout {
  targetPercent: 50;
  emeraldBandHalfPct: number;
  yellowBandHalfPct: number;
  leftBoundLabel: string;
  rightBoundLabel: string;
  pins: PositionedPin[];
}

function getScaleUnit(target: number, metric: MetricConfig): number {
  if (metric.errorMode === 'yearGap') {
    return 4; // 4-year high-resolution core around target year
  }
  return Math.max(1, Math.abs(target) * 0.06);
}

function warpDelta(value: number, target: number, scaleUnit: number): number {
  const diff = value - target;
  return Math.sign(diff) * Math.log1p(Math.abs(diff) / scaleUnit);
}

function unwarpDelta(u: number, target: number, scaleUnit: number): number {
  return target + Math.sign(u) * scaleUnit * Math.expm1(Math.abs(u));
}

export function computeNumberLineLayout(
  target: number,
  metricId: MetricId,
  inputPins: NumberLineInputPin[],
): NumberLineLayout {
  const metric = METRIC_CONFIGS[metricId];
  const scaleUnit = getScaleUnit(target, metric);

  // Default comfortable window (~ +/-28% relative or +/-14 years) when no/close pins exist
  const defaultSpanVal =
    metric.errorMode === 'yearGap' ? target + 14 : target * 1.28;
  const minMaxU = Math.abs(warpDelta(defaultSpanVal, target, scaleUnit));

  let maxAbsU = minMaxU;
  for (const pin of inputPins) {
    const absU = Math.abs(warpDelta(pin.value, target, scaleUnit));
    if (absU * 1.14 > maxAbsU) {
      maxAbsU = absU * 1.14;
    }
  }

  const usableHalfPct = 43; // maps [-maxAbsU, +maxAbsU] -> [7%, 93%]

  const toPercent = (val: number): number => {
    const u = warpDelta(val, target, scaleUnit);
    const pct = 50 + (u / maxAbsU) * usableHalfPct;
    return Math.max(6, Math.min(94, pct));
  };

  // Shaded sweet-spot bands around 50%
  const emeraldEdgeVal =
    metric.errorMode === 'yearGap' ? target + 1 : target * 1.03;
  const yellowEdgeVal =
    metric.errorMode === 'yearGap' ? target + 4 : target * 1.10;

  const emeraldBandHalfPct = Math.max(
    1.5,
    Math.abs(toPercent(emeraldEdgeVal) - 50),
  );
  const yellowBandHalfPct = Math.max(
    emeraldBandHalfPct + 2,
    Math.abs(toPercent(yellowEdgeVal) - 50),
  );

  // Compute left/right rail bound labels
  const rawLeft = unwarpDelta(-maxAbsU, target, scaleUnit);
  const rawRight = unwarpDelta(maxAbsU, target, scaleUnit);
  const clampedLeft =
    metric.id === 'meltingPoint' ? rawLeft : Math.max(0, rawLeft);

  // Sort pins left-to-right to assign non-overlapping alternating lanes & levels
  const sorted = inputPins
    .map((pin) => ({
      ...pin,
      percent: toPercent(pin.value),
    }))
    .sort((a, b) => a.percent - b.percent);

  const lastPctBySlot: Record<string, number> = {
    'top-0': -100,
    'bottom-0': -100,
    'top-1': -100,
    'bottom-1': -100,
  };

  const MIN_SEPARATION_PCT = 22;

  const positioned: PositionedPin[] = sorted.map((pin, idx) => {
    // Target label sits above 50% rail header, so prefer bottom first if very close to 50%
    const preferredOrder: Array<{ lane: 'top' | 'bottom'; level: 0 | 1 }> =
      idx % 2 === 0
        ? [
            { lane: 'bottom', level: 0 },
            { lane: 'top', level: 0 },
            { lane: 'bottom', level: 1 },
            { lane: 'top', level: 1 },
          ]
        : [
            { lane: 'top', level: 0 },
            { lane: 'bottom', level: 0 },
            { lane: 'top', level: 1 },
            { lane: 'bottom', level: 1 },
          ];

    let chosen = preferredOrder[0];
    for (const candidate of preferredOrder) {
      const key = `${candidate.lane}-${candidate.level}`;
      if (pin.percent - lastPctBySlot[key] >= MIN_SEPARATION_PCT) {
        chosen = candidate;
        break;
      }
    }

    lastPctBySlot[`${chosen.lane}-${chosen.level}`] = pin.percent;

    const align: 'left' | 'center' | 'right' =
      pin.percent < 19 ? 'left' : pin.percent > 81 ? 'right' : 'center';

    return {
      ...pin,
      lane: chosen.lane,
      level: chosen.level,
      align,
    };
  });

  // Restore chronological shot order so DOM rendering stays stable
  const byId = new Map(positioned.map((p) => [p.id, p]));
  const orderedPins = inputPins.map((p) => byId.get(p.id)!);

  return {
    targetPercent: 50,
    emeraldBandHalfPct,
    yellowBandHalfPct,
    leftBoundLabel: metric.formatCompact(clampedLeft),
    rightBoundLabel: metric.formatCompact(rawRight),
    pins: orderedPins,
  };
}
