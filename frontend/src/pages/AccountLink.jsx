import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Lock, MailCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../lib/AuthContext';

const MIN_PASSWORD = 8;

const input =
  'w-full rounded-xl border border-ctp-border-strong bg-ctp-bg px-3.5 py-3 text-sm text-ctp-text placeholder:text-ctp-text-muted outline-none transition-[border-color,box-shadow] focus:border-ctp-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ctp-accent)_18%,transparent)]';

function Shell({ icon: Icon, tone = 'accent', title, children }) {
  const colour = tone === 'ok' ? 'bg-ctp-safe/15 text-ctp-safe' : tone === 'bad' ? 'bg-ctp-danger/15 text-ctp-danger' : 'bg-ctp-accent/15 text-ctp-accent-text';
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center sm:py-24">
      <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full ${colour}`}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-ctp-text sm:text-3xl">{title}</h1>
      {children}
    </div>
  );
}

/** Opened from the link in the "confirm your email" message. */
function VerifyEmail({ token, setActivePage }) {
  const { updateUser } = useAuth();
  const [state, setState] = useState({ status: 'working', text: '' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.verifyEmail(token)
      .then(async (res) => {
        setState({ status: 'ok', text: res.message });
        const me = await api.getCurrentUser(); // refresh the "confirmed" badge if this browser is signed in
        if (me) updateUser(me);
      })
      .catch((err) => setState({ status: 'bad', text: err.message || 'This link is invalid or has expired.' }));
  }, [token, updateUser]);

  if (state.status === 'working') {
    return <Shell icon={Loader2} title="Confirming your email…"><p className="mt-3 text-sm text-ctp-text-muted">One moment.</p></Shell>;
  }
  const ok = state.status === 'ok';
  return (
    <Shell icon={ok ? MailCheck : AlertCircle} tone={ok ? 'ok' : 'bad'} title={ok ? 'Email confirmed' : 'Link not valid'}>
      <p className="mt-3 text-sm leading-relaxed text-ctp-text-muted">{state.text}</p>
      <button type="button" onClick={() => setActivePage?.(ok ? 'profile' : 'scanner')} className="ctp-btn ctp-btn-primary mt-6 h-11 px-6 text-sm cursor-pointer">
        {ok ? 'Go to my profile' : 'Back to the scanner'}
      </button>
      {!ok && <p className="mt-4 text-[13px] text-ctp-text-muted">Log in and open <strong>My profile</strong> to get a new confirmation link.</p>}
    </Shell>
  );
}

/** Opened from the link in the "reset your password" message. */
function ResetPassword({ token }) {
  const { openAuth } = useAuth();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (pw.length < MIN_PASSWORD) { setError(`Use at least ${MIN_PASSWORD} characters.`); return; }
    if (pw !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.resetPassword(token, pw);
      setDone(true);
    } catch (err) {
      setError(err.message || 'Could not reset your password.');
      if (err.status === 400) setExpired(true);
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <Shell icon={CheckCircle2} tone="ok" title="Password changed">
        <p className="mt-3 text-sm leading-relaxed text-ctp-text-muted">Your password has been changed. Log in with the new one.</p>
        <button type="button" onClick={() => openAuth('login')} className="ctp-btn ctp-btn-primary mt-6 h-11 px-6 text-sm cursor-pointer">Log in</button>
      </Shell>
    );
  }

  return (
    <Shell icon={Lock} title="Choose a new password">
      <p className="mt-3 text-sm text-ctp-text-muted">Pick something long that you do not use anywhere else.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-3 text-left">
        <div>
          <label htmlFor="rp-new" className="mb-1.5 block text-[13px] font-medium text-ctp-text-2">New password</label>
          <input id="rp-new" type="password" autoComplete="new-password" className={input} value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} placeholder={`At least ${MIN_PASSWORD} characters`} />
        </div>
        <div>
          <label htmlFor="rp-confirm" className="mb-1.5 block text-[13px] font-medium text-ctp-text-2">Confirm new password</label>
          <input id="rp-confirm" type="password" autoComplete="new-password" className={input} value={confirm} onChange={(e) => { setConfirm(e.target.value); setError(''); }} />
        </div>
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-ctp-danger/30 bg-ctp-danger/10 px-3 py-2.5 text-[13px] text-ctp-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}
          </p>
        )}
        <button type="submit" disabled={busy} className="ctp-btn ctp-btn-primary h-11 w-full rounded-xl text-sm cursor-pointer disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Change password'}
        </button>
        {expired && (
          <button type="button" onClick={() => openAuth('forgot')} className="w-full cursor-pointer text-center text-[13px] font-medium text-ctp-accent-text hover:underline">
            Get a new reset link
          </button>
        )}
      </form>
    </Shell>
  );
}

export default function AccountLink({ link, setActivePage }) {
  if (!link) {
    return (
      <Shell icon={AlertCircle} tone="bad" title="Link not valid">
        <p className="mt-3 text-sm text-ctp-text-muted">This link is missing its code. Open the link from your email again.</p>
      </Shell>
    );
  }
  return link.kind === 'reset'
    ? <ResetPassword token={link.token} />
    : <VerifyEmail token={link.token} setActivePage={setActivePage} />;
}
