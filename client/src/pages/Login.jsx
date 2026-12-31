import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { Logo, LangToggle } from '../components/Layout';
import { Alert, Spinner } from '../components/ui';
import OtpInput from '../components/OtpInput';

const DEMO = [
  ['Student', 'ali.hassan@std.asu.edu.jo'],
  ['Advisor', 'ahmad.khalil@asu.edu.jo'],
  ['Instructor', 'lina.haddad@asu.edu.jo'],
  ['Dept. head', 'omar.nasser@asu.edu.jo'],
  ['Dean of Faculty', 'khaled.saleh@asu.edu.jo'],
  ['Dean of Admission', 'rania.odeh@asu.edu.jo'],
  ['Registrar', 'registrar@asu.edu.jo'],
  ['Admin', 'admin@asu.edu.jo'],
];

export default function Login() {
  const { t } = useI18n();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [step, setStep] = useState('password'); // password | otp | forgot
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [error, setError] = useState(params.get('expired') ? 'Your session expired. Please log in again.' : '');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from || '/'} replace />;

  const submitPassword = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      setChallenge(data.challenge); setDevOtp(data.devOtp || ''); setCode(''); setStep('otp');
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const submitOtp = async (e) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/auth/verify-otp', { challenge, code });
      await login(data.token);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const resend = async () => {
    setError('');
    try {
      const { data } = await api.post('/auth/resend-otp', { challenge });
      setDevOtp(data.devOtp || ''); setInfo('A new code was sent.');
    } catch (err) { setError(errorMessage(err)); }
  };
  const forgot = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setInfo(data.devLink ? `Development mode: reset link → ${data.devLink}` : 'If this e-mail exists, a reset link has been sent.');
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-brand-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo light />
        <div className="relative z-10 max-w-md">
          <h1 className="text-4xl font-semibold leading-tight text-white">{t('tagline')}</h1>
          <p className="mt-4 text-brand-100">Submit sick-leave excuses, credit overload and add/drop requests online. Follow every step, and get a digitally signed document you can verify with a QR code.</p>
        </div>
        <p className="relative z-10 text-sm text-brand-200">Applied Science Private University · Faculty of Information Technology</p>
        <svg className="absolute -bottom-24 -end-24 h-[28rem] w-[28rem] opacity-10" viewBox="0 0 32 32"><path d="M3 24c4-8 7-14 10-14s-1 12 3 12 4-9 7-9 1 8 6 8" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </div>

      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between"><div className="lg:invisible"><Logo /></div><LangToggle /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {step === 'password' && (
            <form onSubmit={submitPassword} className="space-y-4">
              <div><h1>{t('loginTitle')}</h1><p className="mt-1 text-sm text-slate-500">{t('loginHint')}</p></div>
              {error && <Alert tone="error">{error}</Alert>}
              <div><label className="label" htmlFor="email">{t('email')}</label><input id="email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div><label className="label" htmlFor="pw">{t('password')}</label><input id="pw" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
              <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}{t('login')}</button>
              <button type="button" className="w-full text-center text-sm text-brand-600 hover:underline" onClick={() => { setStep('forgot'); setError(''); setInfo(''); }}>{t('forgot')}</button>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="mb-2 text-xs font-medium text-slate-500">{t('demoAccounts')}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO.map(([label, mail]) => (
                    <button type="button" key={mail} className="rounded-md bg-slate-50 px-2 py-1.5 text-start text-xs text-slate-700 hover:bg-brand-50" onClick={() => { setEmail(mail); setPassword('Password123!'); }}>{label}</button>
                  ))}
                </div>
              </div>
            </form>
          )}
          {step === 'otp' && (
            <form onSubmit={submitOtp} className="space-y-5">
              <div><h1>{t('otpTitle')}</h1><p className="mt-1 text-sm text-slate-500">{t('otpSent', { email })}</p></div>
              {error && <Alert tone="error">{error}</Alert>}
              {info && <Alert tone="success">{info}</Alert>}
              {devOtp && <Alert tone="info">{t('devCode', { code: devOtp })}</Alert>}
              <OtpInput value={code} onChange={setCode} autoFocus />
              <button className="btn-primary w-full" disabled={busy || code.length !== 6}>{busy && <Spinner />}{t('verify')}</button>
              <div className="flex justify-between text-sm">
                <button type="button" className="text-slate-500 hover:underline" onClick={() => setStep('password')}>{t('back')}</button>
                <button type="button" className="text-brand-600 hover:underline" onClick={resend}>{t('resend')}</button>
              </div>
            </form>
          )}
          {step === 'forgot' && (
            <form onSubmit={forgot} className="space-y-4">
              <div><h1>{t('forgot')}</h1></div>
              {error && <Alert tone="error">{error}</Alert>}
              {info && <Alert tone="success"><span className="break-all">{info}</span></Alert>}
              <div><label className="label" htmlFor="femail">{t('email')}</label><input id="femail" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <button className="btn-primary w-full" disabled={busy}>{t('sendReset')}</button>
              <button type="button" className="w-full text-sm text-slate-500 hover:underline" onClick={() => { setStep('password'); setInfo(''); }}>{t('back')}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
