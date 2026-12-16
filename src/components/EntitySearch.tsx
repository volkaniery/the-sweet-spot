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

/* Free-text blind input with inline typo autocorrect (no dropdown, never auto-submits a typo) */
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
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setQuery('');
    setSubmitAttempted(false);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [category, shotNumber]);

  const excludedIds = useMemo(() => {
    const ids = new Set(
      placedShots
        .map((s) => s.entityId)
        .filter((id): id is string => Boolean(id)),
    );
    if (excludedEntityIds) {
      for (const id of excludedEntityIds) ids.add(id);
    }
    return ids;
  }, [excludedEntityIds, placedShots]);

  const resolution = useMemo(
    () => resolveAutocorrectEntity(catConfig.dataset, query, excludedIds),
    [catConfig.dataset, excludedIds, query],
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

  const applyCorrection = (entity: AnyEntity) => {
    retroAudio.playSelect();
    setQuery(entity.name);
    setSubmitAttempted(false);
    inputRef.current?.focus();
  };

  const handleAction = () => {
    if (resolution.status === 'exact') {
      onConfirmGuess(resolution.entity);
      return;
    }
    if (resolution.status === 'corrected') {
      // Apply the inline autocorrect without submitting so the player sees & confirms it
      applyCorrection(resolution.entity);
      return;
    }
    setSubmitAttempted(true);
    retroAudio.playMiss();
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

  const buttonDisabled = resolution.status === 'empty' || resolution.status === 'excluded';
  const buttonLabel =
    resolution.status === 'corrected' ? 'APPLY CORRECTION' : 'CONFIRM';

  return (
    <div className="space-y-2.5">
      {/* Header row with fixed height (zero shift) */}
      <div className="flex items-center justify-between h-5 text-xs text-[var(--text-secondary)]">
        <span className="tracking-wider">SHOT {shotNumber} / 3</span>
        {resolution.status === 'exact' && (
          <span className="text-[var(--state-correct)] truncate max-w-[230px]">
            MATCH: {resolution.entity.name}
          </span>
        )}
      </div>

      {/* Free-type input (no suggestion dropdown) */}
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setSubmitAttempted(false);
        }}
        onKeyDown={handleKeyDown}
        placeholder={catConfig.placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label={`Shot ${shotNumber} answer`}
        className={`pixel-input w-full px-3 py-3 text-sm bg-[var(--bg-panel-solid)] border-2 ${
          resolution.status === 'exact'
            ? 'border-[var(--state-correct)] text-[var(--text-primary)]'
            : resolution.status === 'corrected'
              ? 'border-[var(--state-warn)] text-[var(--text-primary)]'
              : 'border-[var(--border-pixel)] text-[var(--text-primary)]'
        } placeholder:text-[var(--text-muted)]`}
      />

      {/* Reserved fixed-height inline autocorrect / feedback row (zero layout shift) */}
      <div
        className="h-7 flex items-center justify-between gap-2 text-xs"
        aria-live="polite"
      >
        {resolution.status === 'corrected' ? (
          <>
            <span className="text-[var(--state-warn)] truncate">
              DID YOU MEAN: <strong>{resolution.entity.name}</strong>?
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
            ALREADY USED: {resolution.entity.name}
          </span>
        ) : submitAttempted && resolution.status === 'none' ? (
          <span className="text-[var(--state-wrong)]">
            NO MATCHING {catConfig.entityNoun.toUpperCase()} FOUND
          </span>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">
            TYPE A {catConfig.entityNoun.toUpperCase()} AND PRESS CONFIRM
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={buttonDisabled}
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
