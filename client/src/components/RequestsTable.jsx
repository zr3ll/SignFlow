import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { fmtDate } from '../lib/format';
import { Empty, StatusBadge } from './ui';

export default function RequestsTable({ rows, link = (r) => `/requests/${r.id}`, showStudent, empty }) {
  const { t, pick } = useI18n();
  const navigate = useNavigate();
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr>
          <th>{t('reference')}</th><th>{t('form')}</th>{showStudent && <th>{t('student')}</th>}<th>{t('status')}</th><th>{t('currentStep')}</th><th>{t('submitted')}</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="cursor-pointer" onClick={() => navigate(link(r))}>
              <td className="font-mono text-xs text-slate-600">{r.reference_no}</td>
              <td className="font-medium text-slate-800">{pick(r.form_title, r.form_title_ar)}</td>
              {showStudent && <td>{r.student_name}</td>}
              <td><StatusBadge status={r.status} /></td>
              <td className="text-slate-600">{r.current_step || '—'}</td>
              <td className="whitespace-nowrap text-slate-500">{fmtDate(r.submitted_at || r.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
