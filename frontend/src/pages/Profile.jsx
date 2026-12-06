import React, { useEffect, useState } from 'react';
import {
  User as UserIcon, Mail, Lock, History as HistoryIcon, ShieldCheck, LogOut, Trash2,
  AlertCircle, CheckCircle2, Loader2, ArrowRight, LogIn, UserPlus,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../lib/AuthContext';
import { formatDate } from '../lib/serverTime';

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

const input =
  'w-full rounded-xl border border-ctp-border-strong bg-ctp-bg px-3.5 py-3 text-sm text-ctp-text placeholder:text-ctp-text-muted outline-none transition-[border-color,box-shadow] focus:border-ctp-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ctp-accent)_18%,transparent)]';

function initials(user) {
  const parts = (user.full_name || user.email || '?').trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[1][0] : '')).toUpperCase();
}

function Card({ icon: Icon, title, hint, danger = false, children }) {
  return (
    <section className={`rounded-2xl border bg-ctp-surface p-5 sm:p-6 ${danger ? 'border-ctp-danger/40' : 'border-ctp-border'}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-ctp-danger/15 text-ctp-danger' : 'bg-ctp-accent/15 text-ctp-accent-text'}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-ctp-text">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] text-ctp-text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ctp-text-2">{label}</label>
      {children}
      {error && <p className="mt-1.5 text-[12.5px] text-ctp-danger">{error}</p>}
    </div>
  );
}

function Message({ state }) {
  if (!state?.text) return null;
  const ok = state.kind === 'ok';
  const Icon = ok ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[13px] ${ok ? 'border-ctp-safe/30 bg-ctp-safe/10 text-ctp-safe' : 'border-ctp-danger/30 bg-ctp-danger/10 text-ctp-danger'}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{state.text}</span>
    </div>
  );
}

function SubmitButton({ busy, children, danger = false }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className={`ctp-btn h-10 rounded-xl px-5 text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${danger ? 'border border-ctp-danger/50 text-ctp-danger hover:bg-ctp-danger/10' : 'ctp-btn-primary'}`}
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export default function Profile({ setActivePage }) {
  const { user, loading, openAuth, logout, updateUser } = useAuth();

  const [counts, setCounts] = useState(null);
  const [name, setName] = useState('');
  const [nameMsg, setNameMsg] = useState(null);
  const [nameBusy, setNameBusy] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [emailPw, setEmailPw] = useState('');
  const [emailMsg, setEmailMsg] = useState(null);
  const [emailBusy, setEmailBusy] = useState(false);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwMsg, setPwMsg] = useState(null);
  const [pwBusy, setPwBusy] = useState(false);

  const [verifyMsg, setVerifyMsg] = useState(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [delPw, setDelPw] = useState('');
  const [delMsg, setDelMsg] = useState(null);
  const [delBusy, setDelBusy] = useState(false);

  useEffect(() => { if (user) setName(user.full_name || ''); }, [user]);

  // How much is saved under this account (the totals only; the list itself lives on the History page).
  useEffect(() => {
    if (!user) { setCounts(null); return undefined; }
    let alive = true;
    Promise.all([api.getHistory('', '', 1, 0), api.getScamHistory('', 'ALL', 'ALL', 1, 0)])
      .then(([urls, scams]) => { if (alive) setCounts({ urls: urls.total || 0, scams: scams.total || 0 }); })
      .catch(() => { if (alive) setCounts(null); });
    return () => { alive = false; };
  }, [user]);

  if (loading) {
    return <div className="flex justify-center py-28" role="status"><span className="ctp-spinner" aria-hidden="true" /></div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-ctp-accent/15 text-ctp-accent-text">
          <UserIcon className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-ctp-text sm:text-3xl">Log in to see your profile</h1>
        <p className="mt-3 text-sm leading-relaxed text-ctp-text-muted">Your profile holds your account details and your scan history, on any device you log in from.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => openAuth('login')} className="ctp-btn ctp-btn-primary h-11 px-6 text-sm cursor-pointer"><LogIn className="h-4 w-4" aria-hidden="true" />Log in</button>
          <button type="button" onClick={() => openAuth('signup')} className="ctp-btn ctp-btn-ghost h-11 border border-ctp-border px-6 text-sm cursor-pointer"><UserPlus className="h-4 w-4" aria-hidden="true" />Sign up</button>
        </div>
      </div>
    );
  }

  const saveName = async (e) => {
    e.preventDefault();
    setNameMsg(null);
    if (name.trim().length > 80) { setNameMsg({ kind: 'err', text: 'Keep your name under 80 characters.' }); return; }
    setNameBusy(true);
    try {
      updateUser(await api.updateProfile(name.trim()));
      setNameMsg({ kind: 'ok', text: 'Name updated.' });
    } catch (err) {
      setNameMsg({ kind: 'err', text: err.message || 'Could not update your name.' });
    } finally { setNameBusy(false); }
  };

  const saveEmail = async (e) => {
    e.preventDefault();
    setEmailMsg(null);
    if (!EMAIL_RE.test(newEmail.trim())) { setEmailMsg({ kind: 'err', text: 'Enter a valid email address.' }); return; }
    if (!emailPw) { setEmailMsg({ kind: 'err', text: 'Enter your current password to confirm.' }); return; }
    setEmailBusy(true);
    try {
      const data = await api.changeEmail(newEmail.trim(), emailPw);
      updateUser(data.user);
      setNewEmail(''); setEmailPw('');
      setEmailMsg({ kind: 'ok', text: `Email changed. Use ${data.user.email} to log in from now on. We sent a link to confirm it.` });
    } catch (err) {
      setEmailMsg({ kind: 'err', text: err.message || 'Could not change your email.' });
    } finally { setEmailBusy(false); }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    if (!curPw) { setPwMsg({ kind: 'err', text: 'Enter your current password.' }); return; }
    if (newPw.length < MIN_PASSWORD) { setPwMsg({ kind: 'err', text: `Use at least ${MIN_PASSWORD} characters for the new password.` }); return; }
    if (newPw !== confirmPw) { setPwMsg({ kind: 'err', text: 'The new passwords do not match.' }); return; }
    setPwBusy(true);
    try {
      await api.changePassword(curPw, newPw);
      setCurPw(''); setNewPw(''); setConfirmPw('');
      setPwMsg({ kind: 'ok', text: 'Password changed. Use the new one next time you log in.' });
    } catch (err) {
      setPwMsg({ kind: 'err', text: err.message || 'Could not change your password.' });
    } finally { setPwBusy(false); }
  };

  const removeAccount = async (e) => {
    e.preventDefault();
    setDelMsg(null);
    if (!delPw) { setDelMsg({ kind: 'err', text: 'Enter your password to confirm.' }); return; }
    if (!window.confirm('Delete your account and all of its saved scans? This cannot be undone.')) return;
    setDelBusy(true);
    try {
      await api.deleteAccount(delPw);
      logout();
      setActivePage?.('home');
    } catch (err) {
      setDelMsg({ kind: 'err', text: err.message || 'Could not delete your account.' });
      setDelBusy(false);
    }
  };

  const resendVerification = async () => {
    setVerifyMsg(null);
    setVerifyBusy(true);
    try {
      const res = await api.resendVerification();
      setVerifyMsg({ kind: 'ok', text: res.message });
    } catch (err) {
      setVerifyMsg({ kind: 'err', text: err.message || 'Could not send the email.' });
    } finally { setVerifyBusy(false); }
  };

  const total = counts ? counts.urls + counts.scams : null;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-ctp-border bg-ctp-surface p-5 sm:p-6">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-ctp-accent/20 text-xl font-semibold text-ctp-accent-text" aria-hidden="true">{initials(user)}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-ctp-text sm:text-2xl">{user.full_name || user.email}</h1>
          <p className="truncate text-sm text-ctp-text-muted">{user.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ctp-text-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-ctp-border px-2.5 py-0.5"><ShieldCheck className="h-3 w-3" aria-hidden="true" />{user.role === 'admin' ? 'Administrator' : 'Analyst'}</span>
            <span>Member since {formatDate(user.created_at)}</span>
            {user.email_verified ? (
              <span className="inline-flex items-center gap-1 text-ctp-safe"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Email confirmed</span>
            ) : (
              <span className="inline-flex items-center gap-2 text-ctp-warn">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />Email not confirmed
                <button type="button" onClick={resendVerification} disabled={verifyBusy} className="cursor-pointer font-medium text-ctp-accent-text underline-offset-2 hover:underline disabled:opacity-60">
                  {verifyBusy ? 'Sending…' : 'Send confirmation link'}
                </button>
              </span>
            )}
          </div>
          <Message state={verifyMsg} />        </div>
        <button type="button" onClick={() => { logout(); setActivePage?.('home'); }} className="ctp-btn ctp-btn-ghost h-10 border border-ctp-border px-4 text-sm cursor-pointer">
          <LogOut className="h-4 w-4" aria-hidden="true" />Log out
        </button>
      </section>

      <Card icon={HistoryIcon} title="Your scan history" hint="Every scan you run while logged in is saved here, on any device.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ctp-text-2">
            {total === null ? 'Loading your totals…' : (
              <>
                <strong className="font-semibold text-ctp-text">{total}</strong> saved {total === 1 ? 'scan' : 'scans'}
                {' '}({counts.urls} link or QR, {counts.scams} message or other)
              </>
            )}
          </p>
          <button type="button" onClick={() => setActivePage?.('history')} className="ctp-btn ctp-btn-primary h-10 rounded-xl px-5 text-sm cursor-pointer">
            View history<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </Card>

      <Card icon={UserIcon} title="Name" hint="Shown in the account menu.">
        <form onSubmit={saveName} noValidate className="space-y-3">
          <Field id="pf-name" label="Full name">
            <input id="pf-name" className={input} value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setNameMsg(null); }} autoComplete="name" />
          </Field>
          <SubmitButton busy={nameBusy}>Save name</SubmitButton>
          <Message state={nameMsg} />
        </form>
      </Card>

      <Card icon={Mail} title="Email address" hint={`Currently ${user.email}. You will need your password to change it.`}>
        <form onSubmit={saveEmail} noValidate className="space-y-3">
          <Field id="pf-email" label="New email">
            <input id="pf-email" type="email" className={input} value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setEmailMsg(null); }} placeholder="you@example.com" autoComplete="email" />
          </Field>
          <Field id="pf-email-pw" label="Current password">
            <input id="pf-email-pw" type="password" className={input} value={emailPw} onChange={(e) => { setEmailPw(e.target.value); setEmailMsg(null); }} autoComplete="current-password" />
          </Field>
          <SubmitButton busy={emailBusy}>Change email</SubmitButton>
          <Message state={emailMsg} />
        </form>
      </Card>

      <Card icon={Lock} title="Password" hint="Use a long phrase you do not use anywhere else.">
        <form onSubmit={savePassword} noValidate className="space-y-3">
          <Field id="pf-cur" label="Current password">
            <input id="pf-cur" type="password" className={input} value={curPw} onChange={(e) => { setCurPw(e.target.value); setPwMsg(null); }} autoComplete="current-password" />
          </Field>
          <Field id="pf-new" label="New password">
            <input id="pf-new" type="password" className={input} value={newPw} onChange={(e) => { setNewPw(e.target.value); setPwMsg(null); }} placeholder={`At least ${MIN_PASSWORD} characters`} autoComplete="new-password" />
          </Field>
          <Field id="pf-confirm" label="Confirm new password">
            <input id="pf-confirm" type="password" className={input} value={confirmPw} onChange={(e) => { setConfirmPw(e.target.value); setPwMsg(null); }} autoComplete="new-password" />
          </Field>
          <SubmitButton busy={pwBusy}>Change password</SubmitButton>
          <Message state={pwMsg} />
          <p className="text-[12.5px] text-ctp-text-muted">Other devices stay logged in until they sign out or their session expires (7 days).</p>
        </form>
      </Card>

      <Card icon={Trash2} danger title="Delete account" hint="Permanently removes your account and every scan saved under it. This cannot be undone.">
        <form onSubmit={removeAccount} noValidate className="space-y-3">
          <Field id="pf-del" label="Your password">
            <input id="pf-del" type="password" className={input} value={delPw} onChange={(e) => { setDelPw(e.target.value); setDelMsg(null); }} autoComplete="current-password" />
          </Field>
          <SubmitButton busy={delBusy} danger>Delete my account</SubmitButton>
          <Message state={delMsg} />
        </form>
      </Card>
    </div>
  );
}
