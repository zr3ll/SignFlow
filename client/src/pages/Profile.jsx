import { useState } from 'react';
import api, { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { fullName } from '../lib/format';
import { Alert, PageHeader, useToast } from '../components/ui';

export default function Profile() {
  const { user } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setError('');
    try { await api.post('/auth/change-password', pw); toast(t('passwordChanged')); setPw({ currentPassword: '', newPassword: '' }); } catch (err) { setError(errorMessage(err)); }
  };
  const rows = [
    [t('name'), fullName(user)], [t('email'), user.email], [t('type'), user.user_type], [t('role'), user.roles?.join(', ') || '—'],
    ['Department', user.department?.name || '—'],
    ...(user.profile ? [['Student no.', user.profile.student_no], ['Major', user.profile.major], ['Academic advisor', user.profile.advisor_name || '—']] : []),
  ];
  return (
    <>
      <PageHeader title={t('profile')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad"><dl className="divide-y divide-slate-100">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="text-end font-medium">{v}</dd></div>)}</dl></div>
        <form onSubmit={submit} className="card card-pad space-y-4">
          <h2>{t('changePassword')}</h2>
          {error && <Alert tone="error">{error}</Alert>}
          <div><label className="label">{t('currentPassword')}</label><input type="password" className="input" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></div>
          <div><label className="label">{t('newPassword')}</label><input type="password" minLength={8} className="input" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /><p className="help">At least 8 characters.</p></div>
          <button className="btn-primary">{t('save')}</button>
        </form>
      </div>
    </>
  );
}
