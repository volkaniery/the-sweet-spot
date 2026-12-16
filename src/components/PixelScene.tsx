import type { SceneThemeId } from '../types/game';

interface PixelSceneProps {
  theme: SceneThemeId;
}

/* Full-bleed 160x90 crispEdges pixel-art backdrops with subtle stepped retro animations */
export function PixelScene({ theme }: PixelSceneProps) {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 160 90"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="w-full h-full pixel-art-svg"
      >
        {theme === 'night' && <NightGridScene />}
        {theme === 'geography' && <GeographyMountainScene />}
        {theme === 'cinema' && <CinemaMarqueeScene />}
        {theme === 'science' && <ScienceCircuitScene />}
        {theme === 'wildlife' && <WildlifeSavannaScene />}
        {theme === 'landmarks' && <LandmarksSkylineScene />}
        {theme === 'gaming' && <GamingArcadeScene />}
        {theme === 'food' && <FoodDinerScene />}
        {theme === 'history' && <HistoryObservatoryScene />}
      </svg>
    </div>
  );
}

function NightGridScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="90" fill="#0B0E15" />
      <rect x="0" y="30" width="160" height="24" fill="#101522" />
      <rect x="0" y="54" width="160" height="36" fill="#0D111B" />

      {/* Twinkling pixel starfield */}
      <rect x="16" y="10" width="1" height="1" fill="#8B9BBF" className="px-twinkle-a" />
      <rect x="38" y="18" width="1" height="1" fill="#E8B042" className="px-twinkle-b" />
      <rect x="64" y="8" width="2" height="2" fill="#5D6B8A" className="px-twinkle-c" />
      <rect x="96" y="14" width="1" height="1" fill="#C9D2E8" className="px-twinkle-a" />
      <rect x="122" y="9" width="1" height="1" fill="#E8B042" className="px-twinkle-b" />
      <rect x="142" y="20" width="1" height="1" fill="#8B9BBF" className="px-twinkle-c" />
      <rect x="24" y="26" width="1" height="1" fill="#5D6B8A" className="px-twinkle-b" />
      <rect x="112" y="25" width="1" height="1" fill="#5D6B8A" className="px-twinkle-a" />
      <rect x="78" y="16" width="1" height="1" fill="#C9D2E8" className="px-twinkle-c" />

      {/* Subtle slow-drifting pixel star/satellite */}
      <g className="px-drift-slow">
        <rect x="8" y="22" width="2" height="1" fill="#E8B042" opacity="0.55" />
        <rect x="6" y="22" width="2" height="1" fill="#E8B042" opacity="0.22" />
      </g>

      {/* Distant stepped skyline / mesa */}
      <rect x="0" y="48" width="28" height="6" fill="#161D2E" />
      <rect x="18" y="44" width="20" height="10" fill="#1A2236" />
      <rect x="52" y="46" width="24" height="8" fill="#161D2E" />
      <rect x="92" y="43" width="26" height="11" fill="#1A2236" />
      <rect x="126" y="47" width="34" height="7" fill="#161D2E" />

      {/* Horizon calibration line + pulsing center reticle */}
      <rect x="0" y="54" width="160" height="1" fill="#2A3550" />
      <rect x="79" y="49" width="2" height="11" fill="#3E4D73" className="px-pulse-soft" />
      <rect x="60" y="53" width="1" height="3" fill="#2F3B59" />
      <rect x="100" y="53" width="1" height="3" fill="#2F3B59" />
      <rect x="40" y="53" width="1" height="3" fill="#25304A" />
      <rect x="120" y="53" width="1" height="3" fill="#25304A" />

      {/* Sweeping pixel scanner glint along horizon */}
      <rect x="0" y="54" width="12" height="1" fill="#E8B042" opacity="0.35" className="px-sweep-x" />

      {/* Perspective floor bands */}
      <rect x="0" y="61" width="160" height="1" fill="#151C2C" />
      <rect x="0" y="69" width="160" height="1" fill="#182033" />
      <rect x="0" y="79" width="160" height="1" fill="#1B253B" />
    </>
  );
}

function GeographyMountainScene() {
  return (
    <>
      {/* Twilight sky bands */}
      <rect x="0" y="0" width="160" height="22" fill="#081316" />
      <rect x="0" y="22" width="160" height="18" fill="#0D1E23" />
      <rect x="0" y="40" width="160" height="18" fill="#132B31" />

      {/* Pixel crescent moon & twinkling stars */}
      <rect x="126" y="10" width="6" height="6" fill="#BCECE0" />
      <rect x="128" y="10" width="4" height="4" fill="#081316" />
      <rect x="22" y="9" width="1" height="1" fill="#6EC7B2" className="px-twinkle-a" />
      <rect x="55" y="15" width="1" height="1" fill="#BCECE0" className="px-twinkle-b" />
      <rect x="88" y="8" width="1" height="1" fill="#6EC7B2" className="px-twinkle-c" />
      <rect x="104" y="18" width="1" height="1" fill="#4B9484" className="px-twinkle-a" />

      {/* Slowly drifting pixel clouds */}
      <g className="px-drift-slow" opacity="0.55">
        <rect x="12" y="21" width="14" height="2" fill="#1A3A42" />
        <rect x="15" y="19" width="8" height="2" fill="#214952" />
        <rect x="92" y="25" width="16" height="2" fill="#1A3A42" />
        <rect x="96" y="23" width="9" height="2" fill="#214952" />
      </g>

      {/* Far mountain ridge */}
      <rect x="8" y="44" width="26" height="14" fill="#17363D" />
      <rect x="14" y="39" width="14" height="5" fill="#17363D" />
      <rect x="18" y="36" width="6" height="3" fill="#25545E" />

      <rect x="56" y="40" width="38" height="18" fill="#17363D" />
      <rect x="64" y="34" width="22" height="6" fill="#17363D" />
      <rect x="70" y="30" width="10" height="4" fill="#2B626D" />
      <rect x="73" y="28" width="4" height="2" fill="#5CC9AF" />

      <rect x="112" y="42" width="36" height="16" fill="#17363D" />
      <rect x="120" y="37" width="20" height="5" fill="#17363D" />
      <rect x="126" y="34" width="8" height="3" fill="#25545E" />

      {/* Pine silhouette treeline */}
      <rect x="0" y="56" width="160" height="8" fill="#0B1B1F" />
      {[6, 15, 27, 41, 98, 114, 134, 148].map((x) => (
        <g key={x}>
          <rect x={x + 2} y="49" width="2" height="3" fill="#0B1B1F" />
          <rect x={x + 1} y="52" width="4" height="2" fill="#0B1B1F" />
          <rect x={x} y="54" width="6" height="3" fill="#0B1B1F" />
        </g>
      ))}

      {/* Calm twilight lake + shimmering reflections */}
      <rect x="0" y="64" width="160" height="26" fill="#091619" />
      <rect x="0" y="64" width="160" height="1" fill="#24535C" />
      <rect x="68" y="68" width="14" height="1" fill="#1D464E" className="px-shimmer-a" />
      <rect x="72" y="72" width="8" height="1" fill="#2A6873" className="px-shimmer-b" />
      <rect x="122" y="67" width="10" height="1" fill="#2A6873" className="px-shimmer-b" />
      <rect x="125" y="71" width="5" height="1" fill="#3ED6A0" opacity="0.45" className="px-shimmer-a" />
      <rect x="24" y="74" width="10" height="1" fill="#1D464E" className="px-shimmer-a" />
    </>
  );
}

function CinemaMarqueeScene() {
  return (
    <>
      {/* Noir burgundy dusk sky */}
      <rect x="0" y="0" width="160" height="26" fill="#120A0E" />
      <rect x="0" y="26" width="160" height="22" fill="#1B0F16" />
      <rect x="0" y="48" width="160" height="16" fill="#26141F" />

      {/* Gently pulsing stepped projector light beams */}
      <g className="px-pulse-soft">
        <rect x="22" y="14" width="6" height="44" fill="#331B26" />
        <rect x="24" y="6" width="8" height="12" fill="#3B202C" />
        <rect x="128" y="14" width="6" height="44" fill="#331B26" />
        <rect x="126" y="6" width="8" height="12" fill="#3B202C" />
      </g>

      {/* Retro cinema marquee silhouette */}
      <rect x="0" y="58" width="160" height="32" fill="#10090D" />
      <rect x="10" y="48" width="32" height="10" fill="#1A0E14" />
      <rect x="12" y="46" width="28" height="2" fill="#593524" />
      {/* Alternating chase marquee bulbs */}
      {[14, 18, 22, 26, 30, 34, 38].map((bx, i) => (
        <rect
          key={bx}
          x={bx}
          y="49"
          width="1"
          height="1"
          fill="#F0A838"
          className={i % 2 === 0 ? 'px-twinkle-a' : 'px-twinkle-b'}
        />
      ))}

      {/* Subtle stepped halftone equalizer bars on right */}
      {[118, 124, 130, 136, 142, 148].map((fx, i) => {
        const h = [10, 16, 12, 18, 14, 8][i];
        return (
          <rect
            key={fx}
            x={fx}
            y={58 - h}
            width="3"
            height={h}
            fill={i % 2 === 0 ? '#3E1F2C' : '#542A36'}
            className={i % 2 === 0 ? 'px-eq-a' : 'px-eq-b'}
          />
        );
      })}

      {/* Horizon strip */}
      <rect x="0" y="58" width="160" height="1" fill="#6B3B4B" />
      <rect x="0" y="68" width="160" height="1" fill="#22131B" />
      <rect x="0" y="78" width="160" height="1" fill="#1B0F15" />
    </>
  );
}

function ScienceCircuitScene() {
  return (
    <>
      {/* Deep midnight-violet CRT lab backdrop */}
      <rect x="0" y="0" width="160" height="28" fill="#090B17" />
      <rect x="0" y="28" width="160" height="28" fill="#0E1226" />
      <rect x="0" y="56" width="160" height="34" fill="#0A0D1C" />

      {/* Subtle background grid ticks */}
      {[20, 40, 60, 80, 100, 120, 140].map((gx) => (
        <rect key={gx} x={gx} y="0" width="1" height="56" fill="#141A36" />
      ))}
      {[14, 28, 42].map((gy) => (
        <rect key={gy} x="0" y={gy} width="160" height="1" fill="#141A36" />
      ))}

      {/* Pulsing stepped pixel oscilloscope wave */}
      <g className="px-pulse-soft">
        <rect x="0" y="34" width="18" height="1" fill="#1F5E73" />
        <rect x="18" y="29" width="6" height="5" fill="#287B94" />
        <rect x="24" y="24" width="4" height="5" fill="#45D4F0" opacity="0.6" />
        <rect x="28" y="34" width="14" height="1" fill="#1F5E73" />
        <rect x="118" y="34" width="10" height="1" fill="#1F5E73" />
        <rect x="128" y="26" width="4" height="8" fill="#45D4F0" opacity="0.6" />
        <rect x="132" y="34" width="6" height="6" fill="#287B94" />
        <rect x="138" y="34" width="22" height="1" fill="#1F5E73" />
      </g>

      {/* Traveling data pulse across oscilloscope line */}
      <rect x="0" y="34" width="6" height="1" fill="#45D4F0" opacity="0.55" className="px-sweep-x" />

      {/* Circuit board traces below horizon */}
      <rect x="0" y="56" width="160" height="1" fill="#2C3A70" />
      <rect x="12" y="62" width="26" height="1" fill="#1E2952" />
      <rect x="38" y="62" width="1" height="12" fill="#1E2952" />
      <rect x="37" y="74" width="3" height="3" fill="#45D4F0" opacity="0.5" className="px-twinkle-a" />

      <rect x="114" y="65" width="32" height="1" fill="#1E2952" />
      <rect x="114" y="65" width="1" height="14" fill="#1E2952" />
      <rect x="113" y="79" width="3" height="3" fill="#45D4F0" opacity="0.5" className="px-twinkle-b" />

      {/* Distant lab towers with blinking status LEDs */}
      <rect x="8" y="44" width="10" height="12" fill="#151B38" />
      <rect x="11" y="40" width="4" height="4" fill="#1E2750" />
      <rect x="12" y="41" width="2" height="1" fill="#45D4F0" className="px-twinkle-c" />
      <rect x="140" y="42" width="12" height="14" fill="#151B38" />
      <rect x="144" y="45" width="4" height="2" fill="#45D4F0" opacity="0.55" className="px-twinkle-a" />
    </>
  );
}

function WildlifeSavannaScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="26" fill="#140D09" />
      <rect x="0" y="26" width="160" height="20" fill="#21140D" />
      <rect x="0" y="46" width="160" height="14" fill="#301C11" />
      {/* Setting pixel sun */}
      <rect x="74" y="40" width="12" height="10" fill="#8C481C" opacity="0.65" />
      <rect x="76" y="42" width="8" height="6" fill="#EB8F3E" opacity="0.55" className="px-pulse-soft" />
      {/* Drifting fireflies / dust motes */}
      <rect x="28" y="34" width="1" height="1" fill="#F0B55E" className="px-twinkle-a" />
      <rect x="122" y="28" width="1" height="1" fill="#F0B55E" className="px-twinkle-b" />
      <rect x="96" y="44" width="1" height="1" fill="#EB8F3E" className="px-twinkle-c" />
      {/* Acacia tree silhouettes */}
      <rect x="0" y="58" width="160" height="32" fill="#110B07" />
      <rect x="22" y="44" width="2" height="14" fill="#110B07" />
      <rect x="14" y="41" width="18" height="3" fill="#110B07" />
      <rect x="17" y="39" width="12" height="2" fill="#1C120B" />
      <rect x="130" y="46" width="2" height="12" fill="#110B07" />
      <rect x="123" y="43" width="16" height="3" fill="#110B07" />
      {/* Horizon */}
      <rect x="0" y="58" width="160" height="1" fill="#59351C" />
      <rect x="0" y="68" width="160" height="1" fill="#1F140C" />
      <rect x="0" y="79" width="160" height="1" fill="#1A110A" />
    </>
  );
}

function LandmarksSkylineScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="28" fill="#0D0F16" />
      <rect x="0" y="28" width="160" height="28" fill="#141824" />
      <rect x="0" y="56" width="160" height="34" fill="#0E1018" />
      {/* Drifting clouds */}
      <g className="px-drift-slow" opacity="0.45">
        <rect x="18" y="16" width="16" height="2" fill="#283047" />
        <rect x="110" y="20" width="18" height="2" fill="#283047" />
      </g>
      {/* Monument silhouettes: spire + pyramid + arch */}
      <rect x="20" y="30" width="2" height="26" fill="#1D2233" />
      <rect x="18" y="42" width="6" height="14" fill="#1D2233" />
      <rect x="16" y="50" width="10" height="6" fill="#1D2233" />
      <rect x="20" y="30" width="2" height="2" fill="#E6C153" className="px-twinkle-a" />

      <rect x="124" y="46" width="18" height="10" fill="#1D2233" />
      <rect x="128" y="42" width="10" height="4" fill="#1D2233" />
      <rect x="131" y="39" width="4" height="3" fill="#272E45" />

      {/* City window twinkles */}
      <rect x="18" y="45" width="1" height="1" fill="#E6C153" className="px-twinkle-b" />
      <rect x="22" y="48" width="1" height="1" fill="#E6C153" className="px-twinkle-c" />
      <rect x="132" y="49" width="1" height="1" fill="#E6C153" className="px-twinkle-a" />

      <rect x="0" y="56" width="160" height="1" fill="#3D4663" />
      <rect x="0" y="66" width="160" height="1" fill="#191D2B" />
    </>
  );
}

function GamingArcadeScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="30" fill="#0E0816" />
      <rect x="0" y="30" width="160" height="26" fill="#180D26" />
      <rect x="0" y="56" width="160" height="34" fill="#10091A" />
      {/* Pixel invader silhouettes */}
      <g fill="#4E266E" className="px-drift-slow">
        <rect x="20" y="16" width="6" height="3" />
        <rect x="21" y="15" width="1" height="1" />
        <rect x="24" y="15" width="1" height="1" />
        <rect x="130" y="20" width="6" height="3" />
        <rect x="131" y="19" width="1" height="1" />
        <rect x="134" y="19" width="1" height="1" />
      </g>
      {/* Synth horizon + sweeping laser glint */}
      <rect x="0" y="56" width="160" height="1" fill="#6E358F" />
      <rect x="0" y="56" width="14" height="1" fill="#F062C2" opacity="0.6" className="px-sweep-x" />
      {/* Perspective retro arcade grid */}
      {[16, 36, 56, 80, 104, 124, 144].map((x) => (
        <rect key={x} x={x} y="57" width="1" height="33" fill="#241338" />
      ))}
      <rect x="0" y="63" width="160" height="1" fill="#2A1742" />
      <rect x="0" y="72" width="160" height="1" fill="#311B4D" />
      <rect x="0" y="83" width="160" height="1" fill="#3B215C" />
    </>
  );
}

function FoodDinerScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="32" fill="#140B0B" />
      <rect x="0" y="32" width="160" height="26" fill="#1F1111" />
      <rect x="0" y="58" width="160" height="32" fill="#120A0A" />
      {/* Warm hanging pixel paper lanterns */}
      {[20, 44, 116, 140].map((lx, i) => (
        <g key={lx} className={i % 2 === 0 ? 'px-pulse-soft' : 'px-twinkle-b'}>
          <rect x={lx + 2} y="0" width="1" height="14" fill="#4A2A2A" />
          <rect x={lx} y="14" width="5" height="7" fill="#7D3224" />
          <rect x={lx + 1} y="15" width="3" height="5" fill="#F2745C" opacity="0.7" />
        </g>
      ))}
      {/* Night counter & rising steam pixels */}
      <rect x="0" y="58" width="160" height="1" fill="#63342E" />
      <rect x="26" y="52" width="1" height="3" fill="#8C5951" className="px-shimmer-a" />
      <rect x="132" y="50" width="1" height="4" fill="#8C5951" className="px-shimmer-b" />
      <rect x="0" y="70" width="160" height="1" fill="#241414" />
    </>
  );
}

function HistoryObservatoryScene() {
  return (
    <>
      <rect x="0" y="0" width="160" height="30" fill="#110F0C" />
      <rect x="0" y="30" width="160" height="26" fill="#1B1712" />
      <rect x="0" y="56" width="160" height="34" fill="#12100D" />
      {/* Star chart constellations */}
      <rect x="24" y="14" width="1" height="1" fill="#D9AE6C" className="px-twinkle-a" />
      <rect x="42" y="20" width="1" height="1" fill="#A68B60" className="px-twinkle-b" />
      <rect x="118" y="12" width="1" height="1" fill="#D9AE6C" className="px-twinkle-c" />
      <rect x="136" y="22" width="1" height="1" fill="#A68B60" className="px-twinkle-a" />
      {/* Observatory dome silhouette */}
      <rect x="12" y="46" width="22" height="10" fill="#241E17" />
      <rect x="16" y="42" width="14" height="4" fill="#241E17" />
      <rect x="19" y="40" width="8" height="2" fill="#332A1F" />
      {/* Timeline ticks across horizon */}
      <rect x="0" y="56" width="160" height="1" fill="#524432" />
      {[20, 40, 60, 80, 100, 120, 140].map((tx) => (
        <rect key={tx} x={tx} y="55" width="1" height="3" fill="#705D44" />
      ))}
      <rect x="0" y="56" width="10" height="1" fill="#D9AE6C" opacity="0.45" className="px-sweep-x" />
    </>
  );
}
