import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyThemePalette } from '../styles/themes';
import type {
  AnyEntity,
  DailyPuzzle,
  GamePhase,
  JuiceEvent,
  LifetimeStats,
  RoundResult,
  SceneThemeId,
  ShotRecord,
} from '../types/game';
import { retroAudio } from '../utils/audio';
import {
  generateDailyPuzzle,
  generatePracticePuzzle,
  getLocalDateKey,
} from '../utils/dailyGenerator';
import { loadDailyPuzzleForDate } from '../utils/dailyLoader';
import {
  computeRoundResult,
  createTimeoutShot,
  evaluateGuessShot,
} from '../utils/scoring';
import {
  clearAllDevStorage,
  loadLifetimeStats,
  loadMutedPreference,
  loadPersistedDailyRun,
  recordDailyCompletion,
  saveMutedPreference,
  savePersistedDailyRun,
} from '../utils/storage';

export const SHOT_DURATION_MS = 20_000;

export function useGameState(timerPausedExternally = false) {
  const initialDateKey = useMemo(() => getLocalDateKey(), []);
  const initialDailyPuzzle = useMemo(
    () => generateDailyPuzzle(initialDateKey),
    [initialDateKey],
  );
  const persisted = useMemo(
    () => loadPersistedDailyRun(initialDateKey),
    [initialDateKey],
  );

  const [puzzle, setPuzzle] = useState<DailyPuzzle>(initialDailyPuzzle);

  // Hydrate today's static /daily/YYYY-MM.json schedule (with instant offline fallback already loaded)
  useEffect(() => {
    if (puzzle.mode !== 'daily') return;
    let cancelled = false;
    void loadDailyPuzzleForDate(puzzle.dateKey).then((loaded) => {
      if (!cancelled && loaded.seedKey !== puzzle.seedKey) {
        setPuzzle(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [puzzle.dateKey, puzzle.mode, puzzle.seedKey]);
  const [phase, setPhase] = useState<GamePhase>(
    () => persisted?.phase ?? 'entry',
  );
  const [currentRoundIndex, setCurrentRoundIndex] = useState<number>(
    () => persisted?.currentRoundIndex ?? 0,
  );
  const [currentRoundShots, setCurrentRoundShots] = useState<ShotRecord[]>(
    () => persisted?.currentRoundShots ?? [],
  );
  const [completedRounds, setCompletedRounds] = useState<RoundResult[]>(
    () => persisted?.completedRounds ?? [],
  );
  const [shotDeadlineMs, setShotDeadlineMs] = useState<number | null>(
    () => persisted?.shotDeadlineMs ?? null,
  );
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (persisted?.phase === 'active_shot' && persisted.shotDeadlineMs) {
      return Math.max(0, persisted.shotDeadlineMs - Date.now());
    }
    return SHOT_DURATION_MS;
  });

  const [lifetimeStats, setLifetimeStats] = useState<LifetimeStats>(() =>
    loadLifetimeStats(),
  );
  const [muted, setMuted] = useState<boolean>(() => {
    const m = loadMutedPreference();
    retroAudio.setMuted(m);
    return m;
  });
  const [juiceEvent, setJuiceEvent] = useState<JuiceEvent | null>(null);
  const juiceIdRef = useRef(1);

  // Candidate registered by EntitySearch so expiring at 0s auto-locks selection
  const autoLockCandidateRef = useRef<AnyEntity | null>(null);
  const lastTickSecRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);

  // Pause & shift wall-clock deadline when external overlay (e.g. Rules modal) opens
  useEffect(() => {
    if (phase !== 'active_shot') {
      pausedAtRef.current = null;
      return;
    }
    if (timerPausedExternally) {
      if (pausedAtRef.current === null) {
        pausedAtRef.current = Date.now();
      }
    } else if (pausedAtRef.current !== null) {
      const pausedDuration = Math.max(0, Date.now() - pausedAtRef.current);
      pausedAtRef.current = null;
      setShotDeadlineMs((prev) => (prev ? prev + pausedDuration : prev));
    }
  }, [timerPausedExternally, phase]);

  const currentRoundSpec = puzzle.rounds[currentRoundIndex] ?? puzzle.rounds[0];

  const activeTheme: SceneThemeId =
    phase === 'entry' || phase === 'summary'
      ? 'night'
      : currentRoundSpec.category;

  useEffect(() => {
    applyThemePalette(activeTheme);
  }, [activeTheme]);

  // Persist Daily run state whenever state transitions
  useEffect(() => {
    if (puzzle.mode !== 'daily') return;
    if (phase === 'entry') return;
    savePersistedDailyRun({
      version: 1,
      dateKey: puzzle.dateKey,
      editionNumber: puzzle.editionNumber,
      phase,
      currentRoundIndex,
      currentRoundShots,
      completedRounds,
      shotDeadlineMs: phase === 'active_shot' ? shotDeadlineMs : null,
    });
  }, [
    puzzle,
    phase,
    currentRoundIndex,
    currentRoundShots,
    completedRounds,
    shotDeadlineMs,
  ]);

  const triggerJuice = useCallback(
    (kind: JuiceEvent['kind'], label: string) => {
      const id = juiceIdRef.current++;
      setJuiceEvent({ id, kind, label });
    },
    [],
  );

  const finalizeRound = useCallback(
    (shots: ShotRecord[], lockedSniper: boolean) => {
      const result = computeRoundResult(currentRoundSpec, shots, lockedSniper);
      const nextCompleted = [...completedRounds, result];
      setCompletedRounds(nextCompleted);
      setShotDeadlineMs(null);
      setPhase('round_recap');
      autoLockCandidateRef.current = null;

      if (result.bonusType === 'bullseye') {
        retroAudio.playBullseye();
        triggerJuice('bullseye', `BULLSEYE +${result.totalScore}`);
      } else if (result.bonusType === 'sniper') {
        retroAudio.playWin();
        triggerJuice('win', `SNIPER +${result.totalScore}`);
      } else if (result.totalScore >= 750) {
        retroAudio.playWin();
        triggerJuice('win', `+${result.totalScore} PTS`);
      } else if (result.totalScore > 0) {
        retroAudio.playGood();
        triggerJuice('good', `+${result.totalScore} PTS`);
      } else {
        retroAudio.playMiss();
        triggerJuice('miss', '0 PTS');
      }
    },
    [completedRounds, currentRoundSpec, triggerJuice],
  );

  const submitEntityGuess = useCallback(
    (entity: AnyEntity) => {
      if (phase !== 'active_shot') return;
      const alreadyUsed = currentRoundShots.some(
        (s) => s.entityId === entity.id,
      );
      if (alreadyUsed) return;

      retroAudio.unlockAndStart();
      retroAudio.playLock();

      const shotIndex = currentRoundShots.length;
      const evaluated = evaluateGuessShot(shotIndex, entity, currentRoundSpec);
      const nextShots = [...currentRoundShots, evaluated];
      setCurrentRoundShots(nextShots);
      autoLockCandidateRef.current = null;
      lastTickSecRef.current = null;

      // 1. Exact / #1 Bullseye ends round immediately with +50 bonus
      if (evaluated.isBullseye) {
        finalizeRound(nextShots, false);
        return;
      }

      // 2. Shot 1 Sniper eligible (<= 2% or <= 1 yr): pause timer for Sniper choice
      if (evaluated.isSniperEligible) {
        setShotDeadlineMs(null);
        setPhase('sniper_prompt');
        retroAudio.playSniperReady();
        triggerJuice('good', 'SNIPER READY');
        return;
      }

      // 3. Shot 3 completes the round
      if (nextShots.length >= 3) {
        finalizeRound(nextShots, false);
        return;
      }

      // 4. Otherwise give shot feedback & start fresh 20s deadline for next shot
      if (evaluated.tier === 'emerald' || evaluated.tier === 'yellow') {
        retroAudio.playGood();
      } else if (evaluated.tier === 'red') {
        retroAudio.playMiss();
        triggerJuice('miss', `${evaluated.displayDelta} OFF`);
      }

      const nextDeadline = Date.now() + SHOT_DURATION_MS;
      setShotDeadlineMs(nextDeadline);
      setRemainingMs(SHOT_DURATION_MS);
    },
    [currentRoundShots, currentRoundSpec, finalizeRound, phase, triggerJuice],
  );

  const handleShotTimeout = useCallback(() => {
    if (phase !== 'active_shot') return;

    // Auto-lock staged or top-highlighted valid candidate if present!
    const candidate = autoLockCandidateRef.current;
    if (
      candidate &&
      !currentRoundShots.some((s) => s.entityId === candidate.id)
    ) {
      submitEntityGuess(candidate);
      return;
    }

    const shotIndex = currentRoundShots.length;
    const timeoutShot = createTimeoutShot(shotIndex);
    const nextShots = [...currentRoundShots, timeoutShot];
    setCurrentRoundShots(nextShots);
    lastTickSecRef.current = null;

    if (nextShots.length >= 3) {
      finalizeRound(nextShots, false);
      return;
    }

    retroAudio.playMiss();
    triggerJuice('miss', 'TIME OUT');
    const nextDeadline = Date.now() + SHOT_DURATION_MS;
    setShotDeadlineMs(nextDeadline);
    setRemainingMs(SHOT_DURATION_MS);
  }, [currentRoundShots, finalizeRound, phase, submitEntityGuess, triggerJuice]);

  // Keep latest timeout handler in ref so timer effect doesn't restart unnecessarily
  const timeoutHandlerRef = useRef(handleShotTimeout);
  timeoutHandlerRef.current = handleShotTimeout;

  // Wall-clock 20s per-shot timer loop (pauses cleanly while external modal is open)
  useEffect(() => {
    if (phase !== 'active_shot' || timerPausedExternally) return;

    let deadline = shotDeadlineMs;
    if (!deadline) {
      deadline = Date.now() + SHOT_DURATION_MS;
      setShotDeadlineMs(deadline);
    }

    const updateClock = () => {
      const rem = Math.max(0, deadline! - Date.now());
      setRemainingMs(rem);

      if (rem <= 0) {
        timeoutHandlerRef.current();
        return;
      }

      const secLeft = Math.ceil(rem / 1000);
      if (secLeft <= 5 && secLeft >= 1 && lastTickSecRef.current !== secLeft) {
        lastTickSecRef.current = secLeft;
        retroAudio.playTick();
      }
    };

    updateClock();
    const intervalId = window.setInterval(updateClock, 50);
    return () => window.clearInterval(intervalId);
  }, [phase, shotDeadlineMs, timerPausedExternally]);

  const startPlay = useCallback(() => {
    retroAudio.unlockAndStart();
    retroAudio.playTap();
    const deadline = Date.now() + SHOT_DURATION_MS;
    setCurrentRoundIndex(0);
    setCurrentRoundShots([]);
    setCompletedRounds([]);
    setShotDeadlineMs(deadline);
    setRemainingMs(SHOT_DURATION_MS);
    lastTickSecRef.current = null;
    setPhase('active_shot');
  }, []);

  const confirmSniperLockIn = useCallback(() => {
    if (phase !== 'sniper_prompt') return;
    retroAudio.unlockAndStart();
    finalizeRound(currentRoundShots, true);
  }, [currentRoundShots, finalizeRound, phase]);

  const continueAfterSniper = useCallback(() => {
    if (phase !== 'sniper_prompt') return;
    retroAudio.unlockAndStart();
    retroAudio.playTap();
    const deadline = Date.now() + SHOT_DURATION_MS;
    setShotDeadlineMs(deadline);
    setRemainingMs(SHOT_DURATION_MS);
    lastTickSecRef.current = null;
    setPhase('active_shot');
  }, [phase]);

  const advanceFromRecap = useCallback(() => {
    if (phase !== 'round_recap') return;
    retroAudio.unlockAndStart();
    retroAudio.playTap();

    if (currentRoundIndex + 1 < puzzle.rounds.length) {
      const deadline = Date.now() + SHOT_DURATION_MS;
      setCurrentRoundIndex((idx) => idx + 1);
      setCurrentRoundShots([]);
      setShotDeadlineMs(deadline);
      setRemainingMs(SHOT_DURATION_MS);
      lastTickSecRef.current = null;
      setPhase('active_shot');
    } else {
      // Completed all 3 rounds
      if (puzzle.mode === 'daily') {
        const finalScore = completedRounds.reduce(
          (sum, r) => sum + r.totalScore,
          0,
        );
        const updated = recordDailyCompletion(puzzle.dateKey, finalScore);
        setLifetimeStats(updated);
      }
      setShotDeadlineMs(null);
      setPhase('summary');
    }
  }, [completedRounds, currentRoundIndex, phase, puzzle]);

  const startPracticeMode = useCallback(() => {
    retroAudio.unlockAndStart();
    retroAudio.playTap();
    const nextPractice = generatePracticePuzzle();
    const deadline = Date.now() + SHOT_DURATION_MS;
    setPuzzle(nextPractice);
    setCurrentRoundIndex(0);
    setCurrentRoundShots([]);
    setCompletedRounds([]);
    setShotDeadlineMs(deadline);
    setRemainingMs(SHOT_DURATION_MS);
    lastTickSecRef.current = null;
    setPhase('active_shot');
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      retroAudio.setMuted(next);
      saveMutedPreference(next);
      if (!next) {
        retroAudio.unlockAndStart();
        retroAudio.playTap();
      }
      return next;
    });
  }, []);

  const setAutoLockCandidate = useCallback((entity: AnyEntity | null) => {
    autoLockCandidateRef.current = entity;
  }, []);

  const returnToDaily = useCallback(() => {
    retroAudio.playTap();
    const liveKey = getLocalDateKey();
    const dailyPuzzle = generateDailyPuzzle(liveKey);
    const saved = loadPersistedDailyRun(liveKey);
    setPuzzle(dailyPuzzle);
    setJuiceEvent(null);
    autoLockCandidateRef.current = null;
    lastTickSecRef.current = null;
    pausedAtRef.current = null;

    if (saved) {
      setPhase(saved.phase);
      setCurrentRoundIndex(saved.currentRoundIndex);
      setCurrentRoundShots(saved.currentRoundShots);
      setCompletedRounds(saved.completedRounds);
      setShotDeadlineMs(saved.shotDeadlineMs);
      setRemainingMs(
        saved.phase === 'active_shot' && saved.shotDeadlineMs
          ? Math.max(0, saved.shotDeadlineMs - Date.now())
          : SHOT_DURATION_MS,
      );
    } else {
      setPhase('entry');
      setCurrentRoundIndex(0);
      setCurrentRoundShots([]);
      setCompletedRounds([]);
      setShotDeadlineMs(null);
      setRemainingMs(SHOT_DURATION_MS);
    }
  }, []);

  const resetDevRun = useCallback(() => {
    retroAudio.playTap();
    clearAllDevStorage();
    const freshDaily = generateDailyPuzzle(getLocalDateKey());
    setPuzzle(freshDaily);
    setPhase('entry');
    setCurrentRoundIndex(0);
    setCurrentRoundShots([]);
    setCompletedRounds([]);
    setShotDeadlineMs(null);
    setRemainingMs(SHOT_DURATION_MS);
    setLifetimeStats(loadLifetimeStats());
    setJuiceEvent(null);
    autoLockCandidateRef.current = null;
    lastTickSecRef.current = null;
  }, []);

  const confirmedTotalScore = useMemo(
    () => completedRounds.reduce((sum, r) => sum + r.totalScore, 0),
    [completedRounds],
  );

  return {
    puzzle,
    phase,
    activeTheme,
    currentRoundIndex,
    currentRoundSpec,
    currentRoundShots,
    completedRounds,
    confirmedTotalScore,
    remainingMs,
    shotDurationMs: SHOT_DURATION_MS,
    lifetimeStats,
    muted,
    juiceEvent,
    startPlay,
    submitEntityGuess,
    confirmSniperLockIn,
    continueAfterSniper,
    advanceFromRecap,
    startPracticeMode,
    toggleMute,
    setAutoLockCandidate,
    returnToDaily,
    resetDevRun,
  };
}
