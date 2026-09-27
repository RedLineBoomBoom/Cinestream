import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play } from 'lucide-react';

interface CinestreamIntroProps {
  onComplete: () => void;
}

// Optimized prismatic ribbon spectrum (15 high-contrast beams, hardware-friendly)
const RIBBON_COLORS = [
  '#E50914', '#FF2A36', '#B81D24', '#FF4D5A', '#E50914',
  '#D4AF37', '#FF1E27', '#E50914', '#FF5A6B', '#D4AF37',
  '#990000', '#FF2A36', '#E50914', '#FF0055', '#B81D24',
];

export const CinestreamIntro: React.FC<CinestreamIntroProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'appear' | 'impact' | 'zoom' | 'fade' | 'done'>('appear');
  const hasFinishedRef = useRef(false);
  const hasPlayedAudioRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;
    try {
      sessionStorage.setItem('cinestream_session_intro_shown', 'true');
    } catch {}
    setPhase('fade');
    setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 350);
  }, [onComplete]);

  // Lightweight cinematic "TA-DUM" sound synthesis (low CPU, zero thread blocking)
  const playTaDumSound = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return () => {};
      const ctx = new AudioCtx();

      const executeSound = () => {
        if (hasPlayedAudioRef.current) return;
        hasPlayedAudioRef.current = true;

        try {
          const now = ctx.currentTime;

          // Master limiter
          const masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.9, now);
          masterGain.connect(ctx.destination);

          // 1. "TA" - Punchy sub transient
          const oscTa = ctx.createOscillator();
          const gainTa = ctx.createGain();
          oscTa.type = 'sine';
          oscTa.frequency.setValueAtTime(84, now);
          oscTa.frequency.exponentialRampToValueAtTime(40, now + 0.16);
          gainTa.gain.setValueAtTime(0.85, now);
          gainTa.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          oscTa.connect(gainTa);
          gainTa.connect(masterGain);
          oscTa.start(now);
          oscTa.stop(now + 0.22);

          // 2. "DUM" - Heavy cinematic boom & warm resonant chord
          const dumStart = now + 0.12;

          // Deep bass boom
          const boomOsc = ctx.createOscillator();
          const boomGain = ctx.createGain();
          boomOsc.type = 'triangle';
          boomOsc.frequency.setValueAtTime(98, dumStart);
          boomOsc.frequency.exponentialRampToValueAtTime(32, dumStart + 0.95);
          boomGain.gain.setValueAtTime(0.95, dumStart);
          boomGain.gain.exponentialRampToValueAtTime(0.001, dumStart + 1.1);
          boomOsc.connect(boomGain);
          boomGain.connect(masterGain);
          boomOsc.start(dumStart);
          boomOsc.stop(dumStart + 1.15);

          // Warm harmonic chord (D2, A2, D3)
          const chordFrequencies = [146.83, 220.0, 293.66];
          chordFrequencies.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const filter = ctx.createBiquadFilter();

            osc.type = idx === 0 ? 'triangle' : 'sawtooth';
            osc.frequency.setValueAtTime(freq, dumStart);

            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(480, dumStart);
            filter.frequency.exponentialRampToValueAtTime(140, dumStart + 1.4);

            const targetVol = 0.2 / (idx + 1);
            gain.gain.setValueAtTime(0.001, dumStart);
            gain.gain.linearRampToValueAtTime(targetVol, dumStart + 0.06);
            gain.gain.exponentialRampToValueAtTime(0.0001, dumStart + 1.5);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(masterGain);

            osc.start(dumStart);
            osc.stop(dumStart + 1.55);
          });
        } catch {}
      };

      const tryPlay = () => {
        if (ctx.state === 'running') {
          executeSound();
        } else {
          ctx.resume().then(() => {
            if (ctx.state === 'running') executeSound();
          }).catch(() => {});
        }
      };

      // Slight delay to prevent audio engine from competing with initial paint
      setTimeout(tryPlay, 30);

      // Autoplay fallback unlock on user touch/click
      const unlockEvents = ['pointerdown', 'touchstart', 'click', 'keydown'];
      const onUserGesture = () => {
        tryPlay();
        unlockEvents.forEach((evt) => window.removeEventListener(evt, onUserGesture));
      };
      unlockEvents.forEach((evt) => window.addEventListener(evt, onUserGesture, { once: true }));

      return () => {
        unlockEvents.forEach((evt) => window.removeEventListener(evt, onUserGesture));
      };
    } catch {
      return () => {};
    }
  }, []);

  useEffect(() => {
    // Lock scrolling on html & body during intro
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevTouchAction = document.body.style.touchAction;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    // Start audio
    const cleanupAudio = playTaDumSound();

    // Fast, crisp cinematic pacing (Total duration ~1.8s)
    // 1. Impact at 450ms
    const timer1 = setTimeout(() => {
      setPhase('impact');
    }, 450);

    // 2. Hyperspace zoom at 1050ms
    const timer2 = setTimeout(() => {
      setPhase('zoom');
    }, 1050);

    // 3. Smooth fade out at 1450ms
    const timer3 = setTimeout(() => {
      finishIntro();
    }, 1450);

    // Allow keyboard skip (Escape, Space, Enter)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        finishIntro();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      if (cleanupAudio) cleanupAudio();
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.touchAction = prevTouchAction;
    };
  }, [finishIntro, playTaDumSound]);

  if (phase === 'done') return null;

  return (
    <div
      onClick={finishIntro}
      role="button"
      tabIndex={0}
      aria-label="Skip Cinestream Intro"
      className={`fixed inset-0 z-[99999] w-screen h-[100dvh] min-h-[100dvh] flex items-center justify-center overflow-hidden overscroll-none touch-none select-none transition-opacity duration-350 bg-[#08080a] cursor-pointer transform-gpu ${
        phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: 'radial-gradient(ellipse at center, #1b0709 0%, #08080a 72%)',
        willChange: 'opacity',
      }}
    >
      {/* Discreet 1-tap Skip Button */}
      <div className="absolute top-5 right-5 sm:top-6 sm:right-8 z-30 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            finishIntro();
          }}
          className="text-[10px] sm:text-xs font-mono font-medium tracking-wider uppercase px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white/60 hover:text-white border border-white/10 backdrop-blur-sm transition-all"
        >
          Lewati • Skip
        </button>
      </div>

      {/* Lightweight Dynamic Ambient Glow (Pure CSS Transform, No Backdrop-Filter) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center transform-gpu">
        <div
          className={`w-[260px] h-[260px] sm:w-[440px] sm:h-[440px] rounded-full bg-[#E50914]/25 blur-[50px] sm:blur-[70px] transition-all duration-700 transform-gpu ${
            phase === 'impact' || phase === 'zoom' ? 'scale-130 opacity-95' : 'scale-90 opacity-40'
          }`}
          style={{ willChange: 'transform, opacity' }}
        />
      </div>

      {/* Prismatic Light Spectrum Ribbons (Hardware-Accelerated Translate3d) */}
      {(phase === 'impact' || phase === 'zoom') && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden transform-gpu">
          <div
            className={`relative w-full max-w-[260px] sm:max-w-xl md:max-w-2xl h-[60vh] sm:h-[75vh] flex items-center justify-between px-3 sm:px-6 transition-transform duration-700 ease-out transform-gpu ${
              phase === 'zoom' ? 'scale-[2.6] opacity-0' : 'scale-100 opacity-100'
            }`}
            style={{ willChange: 'transform, opacity' }}
          >
            {RIBBON_COLORS.map((color, i) => {
              const heightMultiplier = 50 + ((i * 19) % 45);
              const delay = (i % 4) * 35;
              const width = 2 + (i % 3);
              const isEven = i % 2 === 0;

              return (
                <div
                  key={i}
                  className={`h-full items-center justify-center transform-gpu ${isEven ? 'flex' : 'hidden sm:flex'}`}
                  style={{
                    animation: `cinestream-ribbon 0.85s cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms forwards`,
                    willChange: 'transform, opacity',
                  }}
                >
                  <div
                    className="rounded-full opacity-85"
                    style={{
                      width: `${width}px`,
                      height: `${heightMultiplier}%`,
                      backgroundColor: color,
                      boxShadow: `0 0 10px ${color}`,
                      willChange: 'transform, opacity',
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Brand Logo & Typography (Hardware-Accelerated) */}
      <div
        className={`relative z-10 flex flex-col items-center justify-center gap-3 sm:gap-4 transition-all duration-700 ease-out transform-gpu ${
          phase === 'appear'
            ? 'scale-100 opacity-100'
            : phase === 'impact'
            ? 'scale-105 opacity-100'
            : 'scale-[3.2] opacity-0'
        }`}
        style={{ willChange: 'transform, opacity' }}
      >
        {/* Iconic Red Play Emblem */}
        <div className="w-14 h-14 sm:w-18 sm:h-18 md:w-20 md:h-20 rounded-2xl bg-[#E50914] flex items-center justify-center shadow-[0_0_40px_rgba(229,9,20,0.85)] border border-red-400/40 p-3.5 sm:p-4 transform-gpu">
          <Play className="w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 text-white fill-white ml-0.5 sm:ml-1 filter drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]" />
        </div>

        {/* Cinematic Wordmark */}
        <div className="relative text-center max-w-full px-2">
          <h1
            className="font-display font-black text-4xl sm:text-6xl md:text-7xl lg:text-8xl tracking-[0.16em] sm:tracking-[0.24em] text-[#E50914] uppercase select-none leading-none"
            style={{
              textShadow: '0 0 24px rgba(229, 9, 20, 0.85), 0 3px 8px rgba(0, 0, 0, 0.9)',
            }}
          >
            CINESTREAM
          </h1>

          {/* Subtitle Accent */}
          <p className="text-center font-sans font-semibold tracking-[0.25em] sm:tracking-[0.45em] text-white/70 text-[9px] sm:text-[11px] md:text-xs uppercase mt-2 sm:mt-2.5 whitespace-nowrap">
            Next-Gen Cinematic Streaming
          </p>
        </div>
      </div>
    </div>
  );
};
