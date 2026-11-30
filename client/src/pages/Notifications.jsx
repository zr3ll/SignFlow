import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { useI18n } from '../lib/i18n';
import { timeAgo } from '../lib/format';
import { Empty, PageHeader, PageLoader } from '../components/ui';

export default function Notifications() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const load = () => api.get('/notifications').then((r) => setData(r.data));
  useEffect(() => { load(); }, []);
  if (!data) return <PageLoader />;
  const open = async (n) => { await api.post(`/notifications/${n.id}/read`); if (n.link) navigate(n.link); else load(); };
  return (
    <>
      <PageHeader title={t('notifications')} actions={data.unread > 0 && <button className="btn-secondary" onClick={() => api.post('/notifications/read-all').then(load)}>Mark all as read</button>} />
      <div className="card">
        {data.items.length ? (
          <ul className="divide-y divide-slate-100">
            {data.items.map((n) => (
              <li key={n.id}>
                <button className={`flex w-full gap-3 px-5 py-4 text-start hover:bg-slate-50 ${n.is_read ? '' : 'bg-brand-50/50'}`} onClick={() => open(n)}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-transparent' : 'bg-brand-500'}`} />
                  <span className="flex-1"><span className="block text-sm font-medium text-slate-900">{n.title}</span><span className="block text-sm text-slate-600">{n.message}</span></span>
                  <span className="whitespace-nowrap text-xs text-slate-400">{timeAgo(n.sent_at, t)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <Empty />}
      </div>
    </>
  );
}
