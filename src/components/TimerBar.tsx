interface TimerBarProps {
  remainingMs: number;
  durationMs: number;
  paused?: boolean;
}

/* Smooth numberless pixel progress bar: Green (>50%) -> Yellow (25-50%) -> Red (<=25%) */
export function TimerBar({
  remainingMs,
  durationMs,
  paused = false,
}: TimerBarProps) {
  const ratio = paused
    ? 1
    : Math.max(0, Math.min(1, remainingMs / Math.max(1, durationMs)));
  const pct = ratio * 100;

  let fillColor = 'var(--state-correct)';
  if (paused) {
    fillColor = 'var(--tier-bullseye)';
  } else if (ratio <= 0.25) {
    fillColor = 'var(--state-wrong)';
  } else if (ratio <= 0.5) {
    fillColor = 'var(--state-warn)';
  }

  return (
    <div
      className="w-full h-2.5 bg-[var(--bg-panel-solid)] border-2 border-[var(--border-pixel)] overflow-hidden mb-3"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={paused ? 'Timer paused for Sniper decision' : 'Shot timer'}
    >
      <div
        className="h-full transition-[background-color] duration-150"
        style={{
          width: `${pct}%`,
          backgroundColor: fillColor,
        }}
      />
    </div>
  );
}
