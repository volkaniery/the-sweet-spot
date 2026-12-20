import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_CONFIG } from '../data/catalog';
import type { AnyEntity, CategoryId, ShotRecord } from '../types/game';
import { retroAudio } from '../utils/audio';
import { resolveAutocorrectEntity } from '../utils/fuzzySearch';

interface EntitySearchProps {
  category: CategoryId;
  shotNumber: number; // 1, 2, 3
  placedShots: ShotRecord[];
  excludedEntityIds?: string[];
  onConfirmGuess: (entity: AnyEntity) => void;
  onAutoLockCandidateChange: (entity: AnyEntity | null) => void;
}

/* Free-text input with forgiving inline autocorrect (waits for user confirm) + clear failed-answer feedback */
export function EntitySearch({
  category,
  shotNumber,
  placedShots,
  excludedEntityIds,
  onConfirmGuess,
  onAutoLockCandidateChange,
}: EntitySearchProps) {
  const catConfig = CATEGORY_CONFIG[category];
  const [query, setQuery] = useState('');
  const [failedFlash, setFailedFlash] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setQuery('');
    setFailedFlash(false);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [category, shotNumber]);

  const guessedIds = useMemo(
    () =>
      new Set(
        placedShots
          .map((s) => s.entityId)
          .filter((id): id is string => Boolean(id)),
      ),
    [placedShots],
  );

  const anchorIds = useMemo(
    () => new Set(excludedEntityIds ?? []),
    [excludedEntityIds],
  );

  const allExcludedIds = useMemo(() => {
    const merged = new Set(guessedIds);
    for (const id of anchorIds) merged.add(id);
    return merged;
  }, [anchorIds, guessedIds]);

  const resolution = useMemo(
    () => resolveAutocorrectEntity(catConfig.dataset, query, allExcludedIds),
    [allExcludedIds, catConfig.dataset, query],
  );

  // On timeout, auto-try submitting whatever exact or autocorrectable answer is in the box
  useEffect(() => {
    onAutoLockCandidateChange(
      resolution.status === 'exact' || resolution.status === 'corrected'
        ? resolution.entity
        : null,
    );
    return () => onAutoLockCandidateChange(null);
  }, [onAutoLockCandidateChange, resolution]);

  const triggerFailureFeedback = () => {
    setFailedFlash(true);
    setShakeCount((c) => c + 1);
    retroAudio.playMiss();
    inputRef.current?.focus();
  };

  const applyCorrection = (entity: AnyEntity) => {
    retroAudio.playSelect();
    setQuery(entity.name);
    setFailedFlash(false);
    inputRef.current?.focus();
  };

  const handleAction = () => {
    if (resolution.status === 'exact') {
      onConfirmGuess(resolution.entity);
      return;
    }
    if (resolution.status === 'corrected') {
      // Fix the typo inline and wait for user confirmation
      applyCorrection(resolution.entity);
      return;
    }
    triggerFailureFeedback();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && resolution.status === 'corrected') {
      e.preventDefault();
      applyCorrection(resolution.entity);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAction();
    }
  };

  const isFailedState =
    failedFlash && (resolution.status === 'none' || resolution.status === 'excluded');

  const buttonLabel =
    resolution.status === 'corrected' ? 'FIX & REVIEW' : 'CONFIRM';

  const isExcludedAnchor =
    resolution.status === 'excluded' && anchorIds.has(resolution.entity.id);

  return (
    <div className="space-y-2.5">
      {/* Header row with fixed height (zero layout shift) */}
      <div className="flex items-center justify-between h-5 text-xs text-[var(--text-secondary)]">
        <span className="tracking-wider">SHOT {shotNumber} / 3</span>
        {resolution.status === 'exact' && (
          <span className="text-[var(--state-correct)] truncate max-w-[240px]">
            READY: {resolution.entity.name}
          </span>
        )}
      </div>

      {/* Free-type input with failed-answer shake & border feedback */}
      <div key={shakeCount} className={isFailedState ? 'animate-micro-shake' : ''}>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setFailedFlash(false);
          }}
          onKeyDown={handleKeyDown}
          placeholder={catConfig.placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={isFailedState}
          aria-label={`Shot ${shotNumber} answer`}
          className={`pixel-input w-full px-3 py-3 text-sm bg-[var(--bg-panel-solid)] border-2 ${
            isFailedState || resolution.status === 'excluded'
              ? 'border-[var(--state-wrong)] text-[var(--text-primary)]'
              : resolution.status === 'exact'
                ? 'border-[var(--state-correct)] text-[var(--text-primary)]'
                : resolution.status === 'corrected'
                  ? 'border-[var(--state-warn)] text-[var(--text-primary)]'
                  : 'border-[var(--border-pixel)] text-[var(--text-primary)]'
          } placeholder:text-[var(--text-muted)]`}
        />
      </div>

      {/* Reserved fixed-height inline autocorrect / failure feedback row (zero shift) */}
      <div
        className="h-7 flex items-center justify-between gap-2 text-xs"
        aria-live="polite"
      >
        {resolution.status === 'corrected' ? (
          <>
            <span className="text-[var(--state-warn)] truncate">
              AUTOCORRECT -&gt; <strong>{resolution.entity.name}</strong>
            </span>
            <button
              type="button"
              onClick={() => applyCorrection(resolution.entity)}
              className="pixel-btn pixel-btn-dark px-2.5 py-0.5 text-[11px] text-[var(--state-warn)] shrink-0"
            >
              USE
            </button>
          </>
        ) : resolution.status === 'excluded' ? (
          <span className="text-[var(--state-wrong)] truncate">
            {isExcludedAnchor
              ? `${resolution.entity.name} IS IN THE PROMPT — PICK ANOTHER`
              : `ALREADY GUESSED ${resolution.entity.name} — TRY ANOTHER`}
          </span>
        ) : isFailedState ? (
          <span className="text-[var(--state-wrong)] truncate">
            NOT RECOGNIZED — CHECK SPELLING OR TRY ANOTHER {catConfig.entityNoun.toUpperCase()}
          </span>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">
            TYPE A {catConfig.entityNoun.toUpperCase()} AND PRESS CONFIRM
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={resolution.status === 'empty'}
        onClick={handleAction}
        className={`pixel-btn w-full py-3 text-xs sm:text-sm tracking-widest font-bold ${
          resolution.status === 'corrected'
            ? 'pixel-btn-gold'
            : 'pixel-btn-primary'
        }`}
      >
        {buttonLabel}
      </button>
    </div>
  );
}
