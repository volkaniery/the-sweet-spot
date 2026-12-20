import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_CONFIG } from '../data/catalog';
import type { AnyEntity, CategoryId, MetricId, ShotRecord } from '../types/game';
import { retroAudio } from '../utils/audio';
import { resolveAutocorrectEntity } from '../utils/fuzzySearch';
import { resolveLiveEntity } from '../utils/liveEntityResolver';

interface EntitySearchProps {
  category: CategoryId;
  metricId: MetricId;
  dataset: AnyEntity[];
  shotNumber: number; // 1, 2, 3
  placedShots: ShotRecord[];
  excludedEntityIds?: string[];
  onConfirmGuess: (entity: AnyEntity) => void;
  onAutoLockCandidateChange: (entity: AnyEntity | null) => void;
  onLiveEntityFound: (entity: AnyEntity) => void;
  onCheckingChange: (checking: boolean) => void;
}

/* Free-text input: autocorrect pops up only after pressing Enter, then user clicks Confirm, then Submit */
export function EntitySearch({
  category,
  metricId,
  dataset,
  shotNumber,
  placedShots,
  excludedEntityIds,
  onConfirmGuess,
  onAutoLockCandidateChange,
  onLiveEntityFound,
  onCheckingChange,
}: EntitySearchProps) {
  const catConfig = CATEGORY_CONFIG[category];
  const [query, setQuery] = useState('');
  const [revealedSuggestion, setRevealedSuggestion] = useState(false);
  const [failedFlash, setFailedFlash] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [checkingLive, setCheckingLive] = useState(false);
  const [liveFoundName, setLiveFoundName] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeLookupRef = useRef(0);

  useEffect(() => {
    activeLookupRef.current += 1;
    setQuery('');
    setRevealedSuggestion(false);
    setFailedFlash(false);
    setCheckingLive(false);
    setLiveFoundName(null);
    onCheckingChange(false);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [category, metricId, onCheckingChange, shotNumber]);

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
    () => resolveAutocorrectEntity(dataset, query, allExcludedIds),
    [allExcludedIds, dataset, query],
  );

  // On timeout, auto-try submitting whatever exact or single autocorrectable answer is in the box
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
    setRevealedSuggestion(false);
    setShakeCount((c) => c + 1);
    retroAudio.playMiss();
    inputRef.current?.focus();
  };

  const confirmSuggestion = (entity: AnyEntity) => {
    retroAudio.playSelect();
    setQuery(entity.name);
    setRevealedSuggestion(false);
    setFailedFlash(false);
    setLiveFoundName(null);
    inputRef.current?.focus();
  };

  const handleAction = async () => {
    if (checkingLive) return;

    // Step 3 (or exact match): submit the confirmed answer
    if (resolution.status === 'exact') {
      onConfirmGuess(resolution.entity);
      return;
    }

    // Step 1 -> Step 2: first Enter pops up the autocorrect suggestion;
    // clicking Confirm (or pressing Enter again) fills it in so user can Submit
    if (resolution.status === 'corrected') {
      if (!revealedSuggestion) {
        retroAudio.playSelect();
        setRevealedSuggestion(true);
        setFailedFlash(false);
        return;
      }
      confirmSuggestion(resolution.entity);
      return;
    }

    if (resolution.status === 'excluded') {
      triggerFailureFeedback();
      return;
    }

    // Live zero-key encyclopedia fallback (Wikidata / OpenFoodFacts)
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      triggerFailureFeedback();
      return;
    }

    const lookupId = ++activeLookupRef.current;
    setCheckingLive(true);
    setFailedFlash(false);
    setRevealedSuggestion(false);
    setLiveFoundName(null);
    onCheckingChange(true);

    const liveRes = await resolveLiveEntity(trimmed, category, metricId);

    if (activeLookupRef.current !== lookupId) return;
    setCheckingLive(false);
    onCheckingChange(false);

    if (liveRes.found && liveRes.entity) {
      if (allExcludedIds.has(liveRes.entity.id)) {
        triggerFailureFeedback();
        return;
      }
      onLiveEntityFound(liveRes.entity);
      retroAudio.playSelect();
      setQuery(liveRes.entity.name);
      setLiveFoundName(liveRes.entity.name);
      inputRef.current?.focus();
      return;
    }

    triggerFailureFeedback();
  };

  const showSuggestion = revealedSuggestion && resolution.status === 'corrected';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && showSuggestion) {
      e.preventDefault();
      confirmSuggestion(resolution.entity);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleAction();
    }
  };

  const isFailedState =
    failedFlash && (resolution.status === 'none' || resolution.status === 'excluded');

  const buttonLabel = checkingLive
    ? 'CHECKING...'
    : showSuggestion
      ? 'CONFIRM'
      : 'SUBMIT';

  const isExcludedAnchor =
    resolution.status === 'excluded' && anchorIds.has(resolution.entity.id);

  const hasAlternatives =
    showSuggestion &&
    resolution.alternatives &&
    resolution.alternatives.length >= 2;

  return (
    <div className="space-y-2.5">
      {/* Header row with fixed height (zero layout shift) */}
      <div className="flex items-center justify-between h-5 text-xs text-[var(--text-secondary)]">
        <span className="tracking-wider">SHOT {shotNumber} / 3</span>
        {resolution.status === 'exact' && (
          <span className="text-[var(--state-correct)] truncate max-w-[260px]">
            {liveFoundName === resolution.entity.name
              ? `FOUND: ${resolution.entity.name}`
              : `READY: ${resolution.entity.name}`}
          </span>
        )}
      </div>

      {/* Free-type input with failed-answer shake & border feedback */}
      <div key={shakeCount} className={isFailedState ? 'animate-micro-shake' : ''}>
        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={checkingLive}
          onChange={(e) => {
            setQuery(e.target.value);
            setRevealedSuggestion(false);
            setFailedFlash(false);
            setLiveFoundName(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder={catConfig.placeholder}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={isFailedState}
          aria-label={`Shot ${shotNumber} answer`}
          className={`pixel-input w-full px-3 py-3 text-sm bg-[var(--bg-panel-solid)] border-2 ${
            isFailedState
              ? 'border-[var(--state-wrong)] text-[var(--text-primary)]'
              : resolution.status === 'exact'
                ? 'border-[var(--state-correct)] text-[var(--text-primary)]'
                : showSuggestion
                  ? 'border-[var(--state-warn)] text-[var(--text-primary)]'
                  : 'border-[var(--border-pixel)] text-[var(--text-primary)]'
          } placeholder:text-[var(--text-muted)]`}
        />
      </div>

      {/* Reserved fixed-height inline autocorrect / disambiguation / failure feedback row */}
      <div
        className="min-h-[32px] flex items-center justify-between gap-2 text-xs"
        aria-live="polite"
      >
        {checkingLive ? (
          <span className="text-[var(--cat-accent)] tracking-wider">
            CHECKING ENCYCLOPEDIA...
          </span>
        ) : hasAlternatives ? (
          <div className="flex items-center gap-1.5 flex-wrap w-full">
            <span className="text-[11px] text-[var(--state-warn)] shrink-0">
              DID YOU MEAN:
            </span>
            {resolution.alternatives!.map((alt) => (
              <button
                key={alt.id}
                type="button"
                onClick={() => confirmSuggestion(alt)}
                className="pixel-btn pixel-btn-dark px-2 py-0.5 text-[11px] text-[var(--state-warn)] truncate max-w-[140px]"
              >
                {alt.name}
              </button>
            ))}
          </div>
        ) : showSuggestion ? (
          <>
            <span className="text-[var(--state-warn)] truncate">
              DID YOU MEAN: <strong>{resolution.entity.name}</strong>?
            </span>
            <button
              type="button"
              onClick={() => confirmSuggestion(resolution.entity)}
              className="pixel-btn pixel-btn-dark px-2.5 py-0.5 text-[11px] text-[var(--state-warn)] shrink-0"
            >
              CONFIRM
            </button>
          </>
        ) : isFailedState && resolution.status === 'excluded' ? (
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
            TYPE A {catConfig.entityNoun.toUpperCase()} AND PRESS ENTER
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={resolution.status === 'empty' || checkingLive}
        onClick={() => void handleAction()}
        className={`pixel-btn w-full py-3 text-xs sm:text-sm tracking-widest font-bold ${
          showSuggestion
            ? 'pixel-btn-gold'
            : 'pixel-btn-primary'
        }`}
      >
        {buttonLabel}
      </button>
    </div>
  );
}
