import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Search, LayoutGrid, QrCode, ListChecks, Clock, Settings, Shield, BarChart3, BookOpen,
  MapPin, TrendingUp, Info, Home, Sun, Moon, ArrowRight, CornerDownLeft,
} from 'lucide-react';

/**
 * Command palette: Ctrl/Cmd+K from anywhere. Jump to a page, switch theme, or paste a link to scan it.
 * Navigation and scanning go through the same handlers the rest of the app uses.
 */
const PAGES = [
  { id: 'dashboard', label: 'Dashboard', hint: 'Overview', icon: LayoutGrid, kw: 'home stats overview' },
  { id: 'scanner', label: 'URL Scanner', hint: 'Check a link', icon: Search, kw: 'scan link url phishing' },
  { id: 'qr-scanner', label: 'QR Scanner', hint: 'Check a QR code', icon: QrCode, kw: 'qr code quishing image' },
  { id: 'bulk-scanner', label: 'Bulk Link Checker', hint: 'Many links at once', icon: ListChecks, kw: 'bulk csv list batch' },
  { id: 'phish-trace', label: 'Phish Trace', hint: 'Attacker infrastructure', icon: MapPin, kw: 'trace geolocation infrastructure ip' },
  { id: 'history', label: 'History', hint: 'Past scans', icon: Clock, kw: 'records audit previous' },
  { id: 'threat-intel', label: 'Threat Intelligence', hint: 'Feeds and signatures', icon: Shield, kw: 'intel feeds watchlist' },
  { id: 'analytics', label: 'Analytics', hint: 'Detection insights', icon: BarChart3, kw: 'charts insights trends' },
  { id: 'learn', label: 'Learn', hint: 'Lessons and quiz', icon: BookOpen, kw: 'academy quiz awareness' },
  { id: 'investment-scanner', label: 'Investment Scam Detector', hint: 'Financial scams', icon: TrendingUp, kw: 'finance investment scam' },
  { id: 'settings', label: 'Settings', hint: 'Appearance and engine', icon: Settings, kw: 'config theme preferences' },
  { id: 'services', label: 'Services', hint: 'What Catch the Phish provides', icon: Shield, kw: 'features tools what we offer' },
  { id: 'about', label: 'About the project', hint: 'Architecture', icon: Info, kw: 'docs architecture ml' },
  { id: 'home', label: 'Landing page', hint: 'Back to start', icon: Home, kw: 'start front' },
];

const looksLikeLink = (s) => {
  const v = s.trim();
  if (!v || /\s/.test(v)) return false;
  return /^https?:\/\//i.test(v) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v);
};

function PaletteInner({ onClose, onNavigate, onScan, theme, onToggleTheme }) {
  const reduced = useReducedMotion();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const lastFocus = useRef(null);

  const items = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = [];
    if (looksLikeLink(q)) {
      out.push({ key: 'scan', group: 'Scan', label: `Scan ${q.trim()}`, hint: 'Analyse without opening it', icon: Shield, run: () => onScan(q.trim()), accent: true });
    }
    PAGES.filter((p) => !term || `${p.label} ${p.hint} ${p.kw}`.toLowerCase().includes(term)).forEach((p) =>
      out.push({ key: p.id, group: 'Go to', label: p.label, hint: p.hint, icon: p.icon, run: () => onNavigate(p.id) }),
    );
    if (!term || 'theme dark light appearance switch'.includes(term) || term.includes('theme')) {
      out.push({ key: 'theme', group: 'Actions', label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', hint: 'Appearance', icon: theme === 'dark' ? Sun : Moon, run: () => onToggleTheme && onToggleTheme(null) });
    }
    return out;
  }, [q, theme, onNavigate, onScan, onToggleTheme]);

  useEffect(() => {
    lastFocus.current = document.activeElement;
    const t = setTimeout(() => { if (inputRef.current) inputRef.current.focus(); }, 30);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
      if (lastFocus.current && lastFocus.current.focus) lastFocus.current.focus();
    };
  }, []);

  useEffect(() => {
    const el = listRef.current && listRef.current.querySelector('[data-sel="true"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const run = (item) => { if (!item) return; onClose(); item.run(); };

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => (items.length ? (s + 1) % items.length : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => (items.length ? (s - 1 + items.length) % items.length : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(items[sel]); }
    else if (e.key === 'Tab') { e.preventDefault(); if (inputRef.current) inputRef.current.focus(); }
  };

  let lastGroup = '';

  return (
    <motion.div
          className="cp-overlay"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className="cp"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            onKeyDown={onKey}
            initial={reduced ? false : { opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="cp-field">
              <Search className="w-4 h-4 shrink-0" strokeWidth={1.7} />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                placeholder="Search pages, or paste a link to scan"
                aria-label="Search pages or paste a link to scan"
                role="combobox"
                aria-expanded="true"
                aria-controls="cp-list"
                aria-activedescendant={items[sel] ? `cp-${items[sel].key}` : undefined}
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className="cp-kbd">Esc</kbd>
            </div>

            <div className="cp-list" id="cp-list" role="listbox" ref={listRef}>
              {items.length === 0 && <p className="cp-empty">Nothing matches "{q}"</p>}
              {items.map((it, i) => {
                const showGroup = it.group !== lastGroup;
                lastGroup = it.group;
                const Icon = it.icon;
                const on = i === sel;
                return (
                  <React.Fragment key={it.key}>
                    {showGroup && <p className="cp-group">{it.group}</p>}
                    <button
                      type="button"
                      id={`cp-${it.key}`}
                      role="option"
                      aria-selected={on}
                      data-sel={on}
                      className={`cp-row ${on ? 'is-on' : ''} ${it.accent ? 'is-scan' : ''}`}
                      onMouseMove={() => setSel(i)}
                      onClick={() => run(it)}
                    >
                      {on && <motion.span layoutId="cp-sel" className="cp-sel" transition={{ type: 'spring', stiffness: 600, damping: 45 }} />}
                      <Icon className="cp-ico" strokeWidth={1.6} />
                      <span className="cp-label">{it.label}</span>
                      <span className="cp-hint">{it.hint}</span>
                      {on ? <CornerDownLeft className="cp-enter" strokeWidth={1.8} /> : <ArrowRight className="cp-enter cp-off" strokeWidth={1.8} />}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            <div className="cp-foot">
              <span><kbd className="cp-kbd">↑</kbd><kbd className="cp-kbd">↓</kbd> Navigate</span>
              <span><kbd className="cp-kbd">↵</kbd> Open</span>
              <span className="cp-foot-r">Links are analysed as text, never opened</span>
            </div>
          </motion.div>
    </motion.div>
  );
}

export default function CommandPalette({ open, ...rest }) {
  return <AnimatePresence>{open && <PaletteInner key="palette" {...rest} />}</AnimatePresence>;
}
