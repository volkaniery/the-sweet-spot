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

/* Free-text input: no live autocorrect while typing; on Enter, invalid guesses autocorrect into the bar and wait for player to Submit */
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
  const [autocorrectedName, setAutocorrectedName] = useState<string | null>(null);
  const [postCorrectionAlts, setPostCorrectionAlts] = useState<AnyEntity[]>([]);
  const [failedFlash, setFailedFlash] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [checkingLive, setCheckingLive] = useState(false);
  const [liveFoundName, setLiveFoundName] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeLookupRef = useRef(0);

  useEffect(() => {
    activeLookupRef.current += 1;
    setQuery('');
    setAutocorrectedName(null);
    setPostCorrectionAlts([]);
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
    setAutocorrectedName(null);
    setPostCorrectionAlts([]);
    setShakeCount((c) => c + 1);
    retroAudio.playMiss();
    inputRef.current?.focus();
  };

  const applyToBar = (entity: AnyEntity, alternatives?: AnyEntity[]) => {
    retroAudio.playSelect();
    setQuery(entity.name);
    setAutocorrectedName(entity.name);
    setPostCorrectionAlts(
      (alternatives ?? []).filter((alt) => alt.id !== entity.id),
    );
    setFailedFlash(false);
    setLiveFoundName(null);
    inputRef.current?.focus();
  };

  const handleAction = async () => {
    if (checkingLive) return;

    // Valid exact guess -> submit
    if (resolution.status === 'exact') {
      onConfirmGuess(resolution.entity);
      return;
    }

    // Invalid/misspelled guess with autocorrect match -> automatically fill the bar and let the player decide whether to submit
    if (resolution.status === 'corrected') {
      applyToBar(resolution.entity, resolution.alternatives);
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
    setAutocorrectedName(null);
    setPostCorrectionAlts([]);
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleAction();
    }
  };

  const isFailedState =
    failedFlash && (resolution.status === 'none' || resolution.status === 'excluded');

  const isJustAutocorrected =
    autocorrectedName !== null &&
    resolution.status === 'exact' &&
    resolution.entity.name === autocorrectedName;

  const isExcludedAnchor =
    resolution.status === 'excluded' && anchorIds.has(resolution.entity.id);

  return (
    <div className="space-y-2.5">
      {/* Header row with fixed height (zero layout shift) */}
      <div className="flex items-center justify-between h-5 text-xs text-[var(--text-secondary)]">
        <span className="tracking-wider">SHOT {shotNumber} / 3</span>
        {resolution.status === 'exact' && (
          <span
            className={`truncate max-w-[260px] ${
              isJustAutocorrected
                ? 'text-[var(--state-warn)]'
                : 'text-[var(--state-correct)]'
            }`}
          >
            {liveFoundName === resolution.entity.name
              ? `FOUND: ${resolution.entity.name}`
              : isJustAutocorrected
                ? `AUTOCORRECTED: ${resolution.entity.name}`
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
            setAutocorrectedName(null);
            setPostCorrectionAlts([]);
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
              : isJustAutocorrected
                ? 'border-[var(--state-warn)] text-[var(--text-primary)]'
                : resolution.status === 'exact'
                  ? 'border-[var(--state-correct)] text-[var(--text-primary)]'
                  : 'border-[var(--border-pixel)] text-[var(--text-primary)]'
          } placeholder:text-[var(--text-muted)]`}
        />
      </div>

      {/* Reserved fixed-height feedback row (never spoils while typing) */}
      <div
        className="min-h-[32px] flex items-center justify-between gap-2 text-xs"
        aria-live="polite"
      >
        {checkingLive ? (
          <span className="text-[var(--cat-accent)] tracking-wider">
            CHECKING ENCYCLOPEDIA...
          </span>
        ) : isJustAutocorrected && postCorrectionAlts.length > 0 ? (
          <div className="flex items-center gap-1.5 flex-wrap w-full">
            <span className="text-[11px] text-[var(--state-warn)] shrink-0">
              AUTOCORRECTED — OR TRY:
            </span>
            {postCorrectionAlts.map((alt) => (
              <button
                key={alt.id}
                type="button"
                onClick={() => applyToBar(alt, [resolution.entity, ...postCorrectionAlts])}
                className="pixel-btn pixel-btn-dark px-2 py-0.5 text-[11px] text-[var(--state-warn)] truncate max-w-[140px]"
              >
                {alt.name}
              </button>
            ))}
          </div>
        ) : isJustAutocorrected ? (
          <span className="text-[var(--state-warn)] truncate">
            AUTOCORRECTED — PRESS SUBMIT TO LOCK IN, OR EDIT
          </span>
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
          isJustAutocorrected ? 'pixel-btn-gold' : 'pixel-btn-primary'
        }`}
      >
        {checkingLive ? 'CHECKING...' : 'SUBMIT'}
      </button>
    </div>
  );
}
