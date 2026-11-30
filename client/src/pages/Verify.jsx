import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/format';
import { Logo, LangToggle } from '../components/Layout';
import { Alert, Spinner } from '../components/ui';
import Icon from '../components/Icon';

/** Public page opened by scanning the QR code on a printed document. No login needed. */
export default function Verify({ embedded }) {
  const { code } = useParams();
  const { t, pick } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const base = embedded ? '/check' : '/verify';
  const [state, setState] = useState(code ? 'loading' : 'input');
  const [doc, setDoc] = useState(null);
  const [input, setInput] = useState('');
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code) { setState('input'); return; }
    setState('loading'); setCheck(null);
    api.get(`/verify/${encodeURIComponent(code)}`).then((r) => { setDoc(r.data); setState(r.data.valid ? 'valid' : 'invalid'); }).catch(() => setState('invalid'));
  }, [code]);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const fd = new FormData(); fd.append('file', file);
    try { setCheck((await api.post(`/verify/${encodeURIComponent(code)}/check`, fd)).data); } catch (e) { setCheck({ error: errorMessage(e) }); } finally { setBusy(false); }
  };

  const content = (
    <>
        <div className="mb-6 flex items-center justify-between gap-3">
          <button type="button" className="btn-secondary btn-sm" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>← {t('back')}</button>
          <h1 className="text-center">{t('verifyTitle')}</h1>
          {code ? <button type="button" className="btn-ghost btn-sm" onClick={() => navigate(base)}>{t('verifyDocument')}</button> : <span className="w-16" />}
        </div>
        {state === 'input' && (
          <form className="card card-pad space-y-3" onSubmit={(e) => { e.preventDefault(); if (input.trim()) navigate(`${base}/${input.trim()}`); }}>
            <label className="label">{t('enterCode')}</label>
            <input className="input font-mono" value={input} onChange={(e) => setInput(e.target.value)} autoFocus />
            <button className="btn-primary w-full">{t('verify')}</button>
          </form>
        )}
        {state === 'loading' && <div className="flex justify-center py-10"><Spinner /></div>}
        {state === 'invalid' && (
          <div className="card card-pad text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600"><Icon name="x" className="h-7 w-7" /></div>
            <h2 className="text-red-700">{t('invalidDoc')}</h2>
            <p className="mt-2 font-mono text-xs text-slate-500">{code}</p>
          </div>
        )}
        {state === 'valid' && doc && (
          <div className="space-y-4">
            <div className="card overflow-hidden">
              <div className="flex items-center gap-3 bg-emerald-600 px-5 py-4 text-white">
                <Icon name="shield" className="h-8 w-8" />
                <div><div className="text-lg font-semibold">{t('validDoc')}</div><div className="text-sm text-emerald-50">Applied Science Private University · SignFlow</div></div>
              </div>
              <dl className="divide-y divide-slate-100 px-5 py-2 text-sm">
                {[[t('form'), pick(doc.form, doc.formAr)], [t('reference'), doc.referenceNo], [t('issuedTo'), `${doc.studentName} (${doc.studentNo})`], [t('submitted'), fmtDate(doc.submittedAt)], [t('issuedOn'), fmtDate(doc.issuedAt)]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="text-end font-medium text-slate-900">{v}</dd></div>
                ))}
              </dl>
            </div>
            <div className="card card-pad">
              <h2 className="mb-3">{t('signedBy')}</h2>
              <ul className="space-y-3">
                {doc.signers.map((s, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="check" className="h-3.5 w-3.5" /></span>
                    <div><div className="font-medium">{s.name}{s.onBehalfOf && <span className="font-normal text-slate-500"> — {t('onBehalfOf', { name: s.onBehalfOf })}</span>}</div><div className="text-slate-500">{s.step} · {fmtDate(s.signedAt)}</div></div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card card-pad">
              <h2 className="mb-1">{t('checkFile')}</h2>
              <p className="mb-3 text-sm text-slate-500">{t('checkFileHint')}</p>
              <label className="btn-secondary cursor-pointer">{busy ? <Spinner /> : <Icon name="file" className="h-4 w-4" />}PDF…<input type="file" accept="application/pdf" className="hidden" onChange={(e) => upload(e.target.files[0])} /></label>
              {check && <div className="mt-3">{check.error ? <Alert tone="error">{check.error}</Alert> : check.match ? <Alert tone="success">{t('fileMatches')}</Alert> : <Alert tone="error">{t('fileModified')}</Alert>}</div>}
            </div>
          </div>
        )}
    </>
  );

  if (embedded) return <div className="mx-auto max-w-xl">{content}</div>;
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-8">
        <Logo />
        <div className="flex items-center gap-1">
          <LangToggle />
          {user ? <Link to="/" className="btn-primary btn-sm">{t('dashboard')}</Link> : <Link to="/login" className="btn-primary btn-sm">{t('login')}</Link>}
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-8">{content}</main>
    </div>
  );
}
