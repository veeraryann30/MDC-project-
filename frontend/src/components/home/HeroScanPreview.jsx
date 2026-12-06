import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Check, AlertTriangle, X, Lock, Globe } from 'lucide-react';
import Logo from '../common/Logo';
import TiltCard from '../common/TiltCard';

/**
 * Decorative product preview for the landing hero. It replays three example scans
 * (dangerous, safe, suspicious) using the same kind of signals the real scanner reports.
 * Nothing here calls the API or claims a live result; it is labelled "Example scan".
 */
const SCENARIOS = [
  {
    url: 'http://paypa1-verify.xyz/login',
    score: 90,
    verdict: 'Dangerous',
    tone: 'danger',
    signals: [
      { t: 'bad', label: 'Lookalike of a known brand (PayPal)' },
      { t: 'bad', label: 'High-risk top-level domain (.xyz)' },
      { t: 'bad', label: 'Insecure HTTP protocol' },
      { t: 'warn', label: 'Login keywords in the path' },
    ],
  },
  {
    url: 'https://www.microsoft.com',
    score: 8,
    verdict: 'Safe',
    tone: 'safe',
    signals: [
      { t: 'ok', label: 'Encrypted HTTPS connection' },
      { t: 'ok', label: 'Matches the official brand domain' },
      { t: 'ok', label: 'No lookalike characters' },
      { t: 'ok', label: 'Clean URL structure' },
    ],
  },
  {
    url: 'https://secure-account-update.info/verify',
    score: 47,
    verdict: 'Suspicious',
    tone: 'warn',
    signals: [
      { t: 'ok', label: 'Encrypted HTTPS connection' },
      { t: 'warn', label: 'Account and verify keywords' },
      { t: 'warn', label: 'Hyphen-stacked domain name' },
      { t: 'warn', label: 'Uncommon top-level domain (.info)' },
    ],
  },
];

const ICON = { ok: Check, warn: AlertTriangle, bad: X };
const RING_R = 44;
const RING_C = 2 * Math.PI * RING_R;

export default function HeroScanPreview() {
  const reduced = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState(reduced ? SCENARIOS[0].url.length : 0);
  const [shown, setShown] = useState(reduced ? SCENARIOS[0].signals.length : 0);
  const [done, setDone] = useState(!!reduced);
  const [score, setScore] = useState(reduced ? SCENARIOS[0].score : 0);
  const paused = useRef(false);

  const sc = SCENARIOS[idx];

  useEffect(() => {
    if (reduced) return undefined;
    let cancelled = false;
    const timers = [];
    let raf = 0;
    const later = (fn, ms) => { const id = setTimeout(() => { if (!cancelled) fn(); }, ms); timers.push(id); };

    setTyped(0); setShown(0); setDone(false); setScore(0);

    // 1. type the URL
    const url = SCENARIOS[idx].url;
    const step = Math.max(18, Math.min(34, 900 / url.length));
    for (let i = 1; i <= url.length; i += 1) later(() => setTyped(i), 350 + i * step);
    const afterType = 350 + url.length * step + 260;

    // 2. reveal each signal in turn
    SCENARIOS[idx].signals.forEach((_, i) => later(() => setShown(i + 1), afterType + i * 340));
    const afterSignals = afterType + SCENARIOS[idx].signals.length * 340 + 120;

    // 3. settle the verdict and count the score up
    later(() => {
      setDone(true);
      const t0 = performance.now();
      const target = SCENARIOS[idx].score;
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 900);
        setScore(Math.round(target * (1 - (1 - p) ** 3)));
        if (p < 1 && !cancelled) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, afterSignals);

    // 4. hold, then move to the next example (waits while hovered)
    const advance = () => {
      if (paused.current) { later(advance, 600); return; }
      setIdx((n) => (n + 1) % SCENARIOS.length);
    };
    later(advance, afterSignals + 900 + 3600);

    return () => { cancelled = true; timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
  }, [idx, reduced]);

  const offset = RING_C * (1 - (done ? sc.score : 0) / 100);

  return (
    <TiltCard
      max={4}
      className={`pv pv-${sc.tone} w-full max-w-[460px] mx-auto`}
      onPointerEnter={() => { paused.current = true; }}
      onPointerLeave={() => { paused.current = false; }}
      role="img"
      aria-label={`Example scan of ${sc.url}: ${sc.verdict}, risk score ${sc.score} out of 100`}
    >
      <div className="pv-head">
        <span className="pv-mark"><Logo size="sm" withWordmark={false} /></span>
        <span className="pv-title">Link scan</span>
        <span className="pv-tag">Example scan</span>
      </div>

      <div className="pv-field">
        <Globe className="w-4 h-4 shrink-0" strokeWidth={1.6} />
        <span className="pv-url">{sc.url.slice(0, typed)}<i className={`pv-caret ${typed >= sc.url.length ? 'is-idle' : ''}`} /></span>
      </div>

      <div className="pv-body">
        <div className="pv-gauge">
          <svg viewBox="0 0 108 108" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="54" cy="54" r={RING_R} className="pv-ring-bg" />
            <circle cx="54" cy="54" r={RING_R} className="pv-ring" strokeDasharray={RING_C} strokeDashoffset={offset} style={{ opacity: done ? 1 : 0 }} />
          </svg>
          <div className="pv-score">
            <b>{score}</b>
            <span>of 100</span>
          </div>
        </div>

        <ul className="pv-signals">
          {sc.signals.map((s, i) => {
            const Icon = ICON[s.t];
            return (
              <li key={s.label} className={`pv-sig pv-sig-${s.t} ${i < shown ? 'is-in' : ''}`}>
                <span className="pv-sig-ico"><Icon className="w-3 h-3" strokeWidth={2.4} /></span>
                <span>{s.label}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="pv-foot">
        <span className={`pv-verdict ${done ? 'is-in' : ''}`}><i />{sc.verdict}</span>
        <span className="pv-never"><Lock className="w-3 h-3" strokeWidth={1.8} /> Never opened or executed</span>
      </div>
    </TiltCard>
  );
}
