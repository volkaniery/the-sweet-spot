import { useCallback, useEffect, useMemo, useState } from 'react';
import { EntitySearch } from './components/EntitySearch';
import { EntryScreen } from './components/EntryScreen';
import { Header } from './components/Header';
import { HudBar } from './components/HudBar';
import { JuiceLayer } from './components/JuiceLayer';
import { NumberLine } from './components/NumberLine';
import { CategoryHeroEmblem } from './components/PixelIcons';
import { PixelScene } from './components/PixelScene';
import { RoundRecap } from './components/RoundRecap';
import { RulesModal } from './components/RulesModal';
import { SniperPrompt } from './components/SniperPrompt';
import { SummaryScreen } from './components/SummaryScreen';
import { TimerBar } from './components/TimerBar';
import { METRIC_CONFIGS } from './data/catalog';
import { useGameState } from './hooks/useGameState';
import type { AnyEntity } from './types/game';
import { retroAudio } from './utils/audio';
import {
  filterDatasetForMetric,
  getLoadedCategoryDataset,
  injectRuntimeEntity,
  loadCategoryDataset,
} from './utils/datasetLoader';
import { pickBestShot } from './utils/scoring';

export function App() {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [checkingLiveEntity, setCheckingLiveEntity] = useState(false);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [stageAnimClass, setStageAnimClass] = useState('');

  const {
    puzzle,
    phase,
    activeTheme,
    currentRoundIndex,
    currentRoundSpec,
    currentRoundShots,
    completedRounds,
    confirmedTotalScore,
    remainingMs,
    shotDurationMs,
    lifetimeStats,
    muted,
    juiceEvent,
    startPlay,
    submitEntityGuess,
    confirmSniperLockIn,
    continueAfterSniper,
    advanceFromRecap,
    toggleMute,
    setAutoLockCandidate,
    loadNewDaily,
  } = useGameState(rulesOpen || checkingLiveEntity);

  // Lazy-load today's 5 encyclopedic JSON datasets in the background on mount
  useEffect(() => {
    let cancelled = false;
    const uniqueCats = Array.from(new Set(puzzle.rounds.map((r) => r.category)));
    void Promise.all(uniqueCats.map((cat) => loadCategoryDataset(cat))).then(() => {
      if (!cancelled) setDatasetVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [puzzle.rounds]);

  const handleLiveEntityFound = useCallback(
    (entity: AnyEntity) => {
      injectRuntimeEntity(currentRoundSpec.category, entity);
      setDatasetVersion((v) => v + 1);
    },
    [currentRoundSpec.category],
  );

  // Full keyboard flow: Enter triggers PLAY on Entry and NEXT ROUND / VIEW SUMMARY on Recap
  useEffect(() => {
    if (rulesOpen) return;
    if (phase !== 'entry' && phase !== 'round_recap') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') {
        return;
      }
      e.preventDefault();
      if (phase === 'entry') {
        startPlay();
      } else if (phase === 'round_recap') {
        advanceFromRecap();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceFromRecap, phase, rulesOpen, startPlay]);

  useEffect(() => {
    if (!juiceEvent) return;
    if (juiceEvent.kind === 'bullseye' || juiceEvent.kind === 'win') {
      setStageAnimClass('animate-win-pop');
    } else if (juiceEvent.kind === 'miss') {
      setStageAnimClass('animate-micro-shake');
    } else {
      setStageAnimClass('');
      return;
    }
    const id = window.setTimeout(() => setStageAnimClass(''), 440);
    return () => window.clearTimeout(id);
  }, [juiceEvent]);

  const currentMetric = METRIC_CONFIGS[currentRoundSpec.metricId];
  const activeRoundDataset = useMemo(() => {
    void datasetVersion;
    return filterDatasetForMetric(
      getLoadedCategoryDataset(currentRoundSpec.category),
      currentMetric,
    );
  }, [currentMetric, currentRoundSpec.category, datasetVersion]);
  const latestRecapResult =
    phase === 'round_recap'
      ? completedRounds[completedRounds.length - 1]
      : undefined;

  const displayedShots =
    phase === 'round_recap' && latestRecapResult
      ? latestRecapResult.shots
      : currentRoundShots;

  const currentBestShot = pickBestShot(displayedShots);
  const bestShotPinId = currentBestShot
    ? `shot-${currentBestShot.shotIndex}`
    : undefined;

  return (
    <>
      {/* Layer 0: Full-bleed animated pixel-art SVG landscape (never -z-10) */}
      <PixelScene theme={activeTheme} />

      {/* Layer 1: Subtle horizontal CRT scanlines */}
      <div
        className="fixed inset-0 z-[1] crt-scanlines"
        aria-hidden="true"
      />

      {/* Layer 40: Retro particle & floating popup juice */}
      <JuiceLayer event={juiceEvent} />

      {/* Layer 30: Sticky top bar */}
      <Header
        editionNumber={puzzle.editionNumber}
        muted={muted}
        onToggleMute={toggleMute}
        onOpenRules={() => {
          retroAudio.playTap();
          setRulesOpen(true);
        }}
      />

      {/* Layer 10: Top-anchored full-screen responsive stage (zero vertical layout shift) */}
      <div className="relative z-10 w-full max-w-[1040px] mx-auto px-3.5 sm:px-6 pb-10 flex-1 flex flex-col">
        {phase === 'entry' && (
          <EntryScreen
            editionNumber={puzzle.editionNumber}
            onPlay={startPlay}
          />
        )}

        {(phase === 'active_shot' ||
          phase === 'sniper_prompt' ||
          phase === 'round_recap') && (
          <main
            key={`${puzzle.seedKey}-${currentRoundIndex}`}
            className={`flex-1 flex flex-col justify-start gap-4 sm:gap-5 pt-4 sm:pt-6 ${stageAnimClass}`}
          >
            {/* Top centered HUD strip */}
            <HudBar
              phase={phase}
              currentRoundIndex={currentRoundIndex}
              currentRoundShots={currentRoundShots}
              completedRounds={completedRounds}
              confirmedTotalScore={confirmedTotalScore}
            />

            {/* Hero Category Emblem + Prompt (stable height so timeline never shifts) */}
            <div className="flex flex-col items-center text-center space-y-2.5 pt-1 min-h-[132px] justify-start">
              <CategoryHeroEmblem category={currentRoundSpec.category} />

              <div className="space-y-1 max-w-[700px]">
                <div className="text-xs sm:text-sm tracking-widest text-[var(--cat-accent)] font-bold">
                  {currentRoundSpec.categoryTitle} // {currentMetric.shortLabel}
                </div>
                <h2 className="text-base sm:text-xl leading-snug text-[var(--text-primary)] m-0 font-normal drop-shadow-[0_2px_0_rgba(0,0,0,0.7)]">
                  {currentRoundSpec.promptText}
                </h2>
              </div>
            </div>

            {/* Wide Full-Screen Calibration Scale (answers displayed directly on timeline) */}
            <NumberLine
              roundSpec={currentRoundSpec}
              shots={displayedShots}
              bestShotId={bestShotPinId}
            />

            {/* Centered Controls Panel (fixed min-height prevents vertical jump across phases) */}
            <div className="w-full max-w-[540px] mx-auto min-h-[214px]">
              {phase === 'active_shot' && (
                <div className="pixel-panel p-4 space-y-3">
                  <TimerBar
                    remainingMs={remainingMs}
                    durationMs={shotDurationMs}
                    paused={rulesOpen || checkingLiveEntity}
                  />
                  <EntitySearch
                    category={currentRoundSpec.category}
                    metricId={currentRoundSpec.metricId}
                    dataset={activeRoundDataset}
                    shotNumber={currentRoundShots.length + 1}
                    placedShots={currentRoundShots}
                    excludedEntityIds={currentRoundSpec.excludedEntityIds}
                    onConfirmGuess={submitEntityGuess}
                    onAutoLockCandidateChange={setAutoLockCandidate}
                    onLiveEntityFound={handleLiveEntityFound}
                    onCheckingChange={setCheckingLiveEntity}
                  />
                </div>
              )}

              {phase === 'sniper_prompt' && currentRoundShots[0] && (
                <div className="pixel-panel p-4 space-y-3">
                  <TimerBar
                    remainingMs={remainingMs}
                    durationMs={shotDurationMs}
                    paused
                  />
                  <SniperPrompt
                    shotOne={currentRoundShots[0]}
                    onConfirmLockIn={confirmSniperLockIn}
                    onTakeShotTwo={continueAfterSniper}
                  />
                </div>
              )}

              {phase === 'round_recap' && latestRecapResult && (
                <div className="pixel-panel p-4">
                  <RoundRecap
                    roundSpec={currentRoundSpec}
                    result={latestRecapResult}
                    isFinalRound={currentRoundIndex >= puzzle.rounds.length - 1}
                    onAdvance={advanceFromRecap}
                  />
                </div>
              )}
            </div>
          </main>
        )}

        {phase === 'summary' && (
          <main className="flex-1 flex flex-col justify-start gap-5 pt-4 sm:pt-6">
            <HudBar
              phase={phase}
              currentRoundIndex={currentRoundIndex}
              currentRoundShots={currentRoundShots}
              completedRounds={completedRounds}
              confirmedTotalScore={confirmedTotalScore}
            />
            <SummaryScreen
              puzzle={puzzle}
              completedRounds={completedRounds}
              lifetimeStats={lifetimeStats}
              onLoadNewDaily={loadNewDaily}
            />
          </main>
        )}
      </div>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </>
  );
}

export default App;
