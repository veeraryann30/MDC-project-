import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, AlertTriangle, X } from 'lucide-react';

/**
 * "Anatomy of a link": an annotated specimen of three example URLs. Each part of the address is
 * a focusable segment; the panel below explains what the scanner looks at in that part.
 * Purely explanatory. It does not scan anything and never opens a link.
 */
const EXAMPLES = [
  {
    id: 'phish',
    label: 'paypa1-verify.xyz',
    parts: [
      { k: 'scheme', text: 'http', tone: 'bad', title: 'Insecure HTTP protocol', body: 'The link is not encrypted. Real sign-in pages use HTTPS, so a login form over plain HTTP is a red flag on its own.' },
      { sep: '://' },
      { k: 'host', text: 'paypa1-verify', tone: 'bad', title: 'Lookalike of a known brand', body: 'The digit 1 stands in for the letter l, and a hyphenated "verify" is a classic lure. The scanner measures how close the name is to PayPal.' },
      { sep: '.' },
      { k: 'tld', text: 'xyz', tone: 'warn', title: 'High-risk top-level domain', body: 'This ending is on the scanner\'s list of domains that attackers favour, so it adds weight to the score.' },
      { k: 'path', text: '/login', tone: 'warn', title: 'Authentication keyword in the path', body: 'Words like login, verify and secure show up in credential-harvesting links, so the path is checked as well.' },
    ],
  },
  {
    id: 'safe',
    label: 'www.microsoft.com',
    parts: [
      { k: 'scheme', text: 'https', tone: 'ok', title: 'Encrypted connection', body: 'The link uses HTTPS. That alone does not make a site safe, but its absence is a warning sign.' },
      { sep: '://' },
      { k: 'sub', text: 'www', tone: 'ok', title: 'Ordinary subdomain', body: 'A plain "www" prefix carries no signal either way.' },
      { sep: '.' },
      { k: 'host', text: 'microsoft', tone: 'ok', title: 'Matches the official brand domain', body: 'The name is the brand\'s own registered domain, not a lookalike of it.' },
      { sep: '.' },
      { k: 'tld', text: 'com', tone: 'ok', title: 'Common top-level domain', body: 'Nothing unusual about the ending.' },
    ],
  },
  {
    id: 'sus',
    label: 'secure-account-update.info',
    parts: [
      { k: 'scheme', text: 'https', tone: 'ok', title: 'Encrypted connection', body: 'HTTPS is present, which is expected but not proof of trust. Phishing sites use it too.' },
      { sep: '://' },
      { k: 'host', text: 'secure-account-update', tone: 'warn', title: 'Hyphen-stacked domain name', body: 'Strings of reassuring words such as secure, account and update are used to look official.' },
      { sep: '.' },
      { k: 'tld', text: 'info', tone: 'warn', title: 'Uncommon top-level domain', body: 'Not a red flag alone, but it adds a little weight alongside the rest.' },
      { k: 'path', text: '/verify', tone: 'warn', title: 'Authentication keyword in the path', body: '"Verify" invites the visitor to type credentials, which is why the scanner reads the path.' },
    ],
  },
];

const TONE_ICON = { ok: Check, warn: AlertTriangle, bad: X };
const TONE_WORD = { ok: 'No flag', warn: 'Caution', bad: 'Flagged' };

export default function LinkAnatomy() {
  const reduced = useReducedMotion();
  const [ex, setEx] = useState(0);
  const [active, setActive] = useState(0);
  const touched = useRef(false);

  const example = EXAMPLES[ex];
  const segs = useMemo(() => example.parts.map((p, i) => ({ ...p, i })).filter((p) => !p.sep), [example]);
  const current = segs.find((s) => s.i === active) || segs[0];
  const flagged = segs.filter((s) => s.tone !== 'ok').length;

  // Reset to the first part whenever the example changes
  useEffect(() => { setActive(segs[0].i); }, [ex]); // eslint-disable-line react-hooks/exhaustive-deps

  // Gentle autoplay through the parts until the visitor takes over
  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => {
      if (touched.current) return;
      setActive((cur) => {
        const idx = segs.findIndex((s) => s.i === cur);
        return segs[(idx + 1) % segs.length].i;
      });
    }, 2800);
    return () => clearInterval(id);
  }, [segs, reduced]);

  const take = (fn) => (...a) => { touched.current = true; fn(...a); };
  const Icon = TONE_ICON[current.tone];

  return (
    <section id="how-it-works" className="ctp-dark bg-ctp-bg text-ctp-text border-t border-ctp-border scroll-mt-24" aria-labelledby="la-title">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
        <div className="max-w-2xl">
          <p className="text-[13px] tracking-wide text-ctp-accent-text">How it works: anatomy of a link</p>
          <h2 id="la-title" className="ctp-display mt-4 text-[length:var(--ctp-text-h1)]">Read a link the way the scanner does.</h2>
          <p className="mt-4 max-w-xl text-[length:var(--ctp-text-body)] leading-relaxed text-ctp-text-2">
            Every address is a stack of small clues. Hover or tab through the parts to see what each one tells us, without ever opening the page.
          </p>
        </div>

        <div className="la mt-12">
          <div className="la-tabs" role="tablist" aria-label="Example links">
            {EXAMPLES.map((e, i) => (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={i === ex}
                className={`la-tab ${i === ex ? 'is-on' : ''}`}
                onClick={take(() => setEx(i))}
              >
                {i === ex && <motion.span layoutId="la-tab" className="la-tab-bg" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <span>{e.label}</span>
              </button>
            ))}
          </div>

          <div className="la-stage" onPointerLeave={() => undefined}>
            <div className="la-url" role="group" aria-label={`Parts of ${example.label}`}>
              {example.parts.map((p, i) =>
                p.sep ? (
                  <span key={`${ex}-${i}`} className="la-sep" aria-hidden="true">{p.sep}</span>
                ) : (
                  <button
                    key={`${ex}-${i}`}
                    type="button"
                    className={`la-seg la-${p.tone} ${active === i ? 'is-active' : ''}`}
                    onPointerEnter={take(() => setActive(i))}
                    onFocus={take(() => setActive(i))}
                    onClick={take(() => setActive(i))}
                    aria-pressed={active === i}
                  >
                    <span className="la-kind">{p.k}</span>
                    <span className="la-text">{p.text}</span>
                    <span className="la-bar" />
                  </button>
                ),
              )}
            </div>

            <div className="la-panel" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${ex}-${current.i}`}
                  className="la-detail"
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className={`la-chip la-${current.tone}`}><Icon className="w-3 h-3" strokeWidth={2.4} />{TONE_WORD[current.tone]}</span>
                  <h3 className="la-h">{current.title}</h3>
                  <p className="la-p">{current.body}</p>
                </motion.div>
              </AnimatePresence>

              <div className="la-tally">
                <div className="la-dots" aria-hidden="true">
                  {segs.map((s) => <i key={s.i} className={`la-${s.tone} ${s.i === current.i ? 'is-now' : ''}`} />)}
                </div>
                <span>{flagged === 0 ? 'No parts flagged' : `${flagged} of ${segs.length} parts flagged`}</span>
              </div>
            </div>
          </div>
          <p className="la-note">Illustrative examples. The scanner reads the same parts on every link you submit, as text only.</p>
        </div>
      </div>
    </section>
  );
}
