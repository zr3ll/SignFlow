import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Logo } from '../components/Layout';
import { Alert } from '../components/ui';

export default function ResetPassword() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token: params.get('token'), password });
      setDone(true);
    } catch (err) { setError(errorMessage(err)); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="card card-pad w-full max-w-sm space-y-4">
        <Logo />
        <h1>{t('newPassword')}</h1>
        {error && <Alert tone="error">{error}</Alert>}
        {done ? <Alert tone="success">{t('resetDone')} <Link className="font-medium underline" to="/login">{t('login')}</Link></Alert> : (
          <>
            <input type="password" minLength={8} className="input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
            <p className="help">At least 8 characters.</p>
            <button className="btn-primary w-full">{t('save')}</button>
          </>
        )}
      </form>
    </div>
  );
}
