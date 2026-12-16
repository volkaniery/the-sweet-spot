import { formatEditionTag } from '../utils/dailyGenerator';
import { BrandCrosshairIcon } from './PixelIcons';

interface EntryScreenProps {
  editionNumber: number;
  onPlay: () => void;
}

/* Full-screen minimalist entry stage: Mark + Edition + Title + one PLAY button */
export function EntryScreen({ editionNumber, onPlay }: EntryScreenProps) {
  return (
    <div className="flex-1 flex items-center justify-center py-8">
      <section className="w-full max-w-[460px] flex flex-col items-center text-center animate-stage-in">
        <div className="w-16 h-16 sm:w-20 sm:h-20 mb-5 flex items-center justify-center bg-[var(--bg-panel)] border-2 border-[var(--border-strong)] shadow-[0_6px_0_rgba(0,0,0,0.48)]">
          <BrandCrosshairIcon className="w-10 h-10 sm:w-12 sm:h-12 text-[var(--text-primary)]" />
        </div>

        <div className="px-3 py-1 mb-3 text-xs tabular-nums tracking-widest bg-[var(--bg-panel)] border-2 border-[var(--border-pixel)] text-[var(--cat-accent)]">
          DAILY {formatEditionTag(editionNumber)}
        </div>

        <h1 className="text-3xl sm:text-5xl tracking-wider text-[var(--text-primary)] mb-8 drop-shadow-[0_4px_0_rgba(0,0,0,0.65)]">
          THE SWEET SPOT
        </h1>

        <button
          type="button"
          onClick={onPlay}
          className="pixel-btn pixel-btn-primary w-full max-w-[240px] py-3.5 text-sm sm:text-base tracking-widest font-bold"
        >
          PLAY
        </button>
      </section>
    </div>
  );
}
