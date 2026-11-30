import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { PageHeader, PageLoader } from '../../components/ui';
import RequestsTable from '../../components/RequestsTable';

export default function AllRequests() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [status, setStatus] = useState('');
  useEffect(() => { api.get('/admin/reports/requests', { params: { status: status || undefined } }).then((r) => setRows(r.data)); }, [status]);
  return (
    <>
      <PageHeader title={t('allRequests')} actions={(
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>{['IN_PROGRESS', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED'].map((s) => <option key={s} value={s}>{t(s)}</option>)}
        </select>
      )} />
      {!rows ? <PageLoader /> : <div className="card"><RequestsTable rows={rows} showStudent /></div>}
    </>
  );
}
