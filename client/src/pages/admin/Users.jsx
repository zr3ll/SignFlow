import { useEffect, useState } from 'react';
import api, { errorMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Alert, Empty, Modal, PageHeader, PageLoader, useToast } from '../../components/ui';

const blank = { fullName: '', fullNameAr: '', email: '', userType: 'STUDENT', title: '', departmentId: '', roles: [], studentNo: '', major: '', academicYear: 1, gpa: '', advisorId: '', password: '' };

export default function Users() {
  const { t } = useI18n();
  const toast = useToast();
  const [users, setUsers] = useState(null);
  const [roles, setRoles] = useState([]);
  const [depts, setDepts] = useState([]);
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/admin/users', { params: { type: type || undefined, search: q || undefined } }).then((r) => setUsers(r.data));
  useEffect(() => { load(); }, [type]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get('/admin/roles').then((r) => setRoles(r.data)); api.get('/admin/departments').then((r) => setDepts(r.data)); }, []);

  const faculty = (users || []).filter((u) => u.user_type === 'FACULTY');
  const openEdit = (u) => {
    setError('');
    setEdit(u ? {
      id: u.id, fullName: u.full_name, fullNameAr: u.full_name_ar || '', email: u.email, userType: u.user_type, title: u.title || '',
      departmentId: u.department_id || '', roles: u.roles, status: u.status, studentNo: u.profile?.student_no || '', major: u.profile?.major || '',
      academicYear: u.profile?.academic_year || 1, gpa: u.profile?.gpa || '', advisorId: u.profile?.advisor_id || '', password: '',
    } : { ...blank });
  };
  const save = async () => {
    setError('');
    const body = { ...edit, departmentId: edit.departmentId || null, advisorId: edit.advisorId || null, gpa: edit.gpa === '' ? null : edit.gpa, password: edit.password || undefined };
    try {
      if (edit.id) await api.put(`/admin/users/${edit.id}`, body);
      else {
        const { data } = await api.post('/admin/users', body);
        if (data.tempPassword) toast(`Temporary password: ${data.tempPassword}`);
      }
      setEdit(null); load();
    } catch (e) { setError(errorMessage(e)); }
  };
  const doImport = async (file) => {
    const fd = new FormData(); fd.append('file', file);
    try { setImportResult((await api.post('/admin/users/import', fd)).data); load(); } catch (e) { setImportResult({ error: errorMessage(e) }); }
  };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <>
      <PageHeader title={t('users')} actions={<><button className="btn-secondary" onClick={() => { setImportResult(null); setImportOpen(true); }}>Import CSV</button><button className="btn-primary" onClick={() => openEdit(null)}>{t('add')}</button></>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <select className="input sm:w-48" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option><option value="STUDENT">Students</option><option value="FACULTY">Faculty</option><option value="ADMIN">Admins</option></select>
        <form className="flex flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); load(); }}><input className="input" placeholder={`${t('search')}…`} value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn-secondary">{t('search')}</button></form>
      </div>
      {!users ? <PageLoader /> : (
        <div className="card overflow-x-auto">
          {users.length ? (
            <table className="table">
              <thead><tr><th>{t('name')}</th><th>{t('email')}</th><th>{t('type')}</th><th>{t('role')}</th><th>{t('status')}</th><th /></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="font-medium">{u.title} {u.full_name}{u.profile && <div className="text-xs text-slate-400">{u.profile.student_no}</div>}</td>
                    <td className="text-slate-600">{u.email}</td><td>{u.user_type}</td>
                    <td><div className="flex flex-wrap gap-1">{u.roles.map((r) => <span key={r} className="badge bg-brand-50 text-brand-700">{r}</span>)}</div></td>
                    <td><span className={`badge ${u.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{u.status}</span></td>
                    <td className="text-end"><button className="btn-ghost btn-sm" onClick={() => openEdit(u)}>{t('edit')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </div>
      )}

      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('edit') : t('add')}
        footer={<><button className="btn-secondary" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn-primary" onClick={save}>{t('save')}</button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            {error && <div className="sm:col-span-2"><Alert tone="error">{error}</Alert></div>}
            <div><label className="label">Full name</label><input className="input" value={edit.fullName} onChange={set('fullName')} /></div>
            <div><label className="label">Arabic name</label><input className="input" dir="rtl" value={edit.fullNameAr} onChange={set('fullNameAr')} /></div>
            <div><label className="label">{t('email')}</label><input className="input" value={edit.email} onChange={set('email')} /></div>
            <div><label className="label">{t('type')}</label><select className="input" value={edit.userType} onChange={set('userType')} disabled={!!edit.id}><option>STUDENT</option><option>FACULTY</option><option>ADMIN</option></select></div>
            <div><label className="label">Department</label><select className="input" value={edit.departmentId} onChange={set('departmentId')}><option value="">—</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            {edit.userType !== 'STUDENT' && <div><label className="label">Title</label><input className="input" placeholder="Dr." value={edit.title} onChange={set('title')} /></div>}
            {edit.userType !== 'STUDENT' && (
              <div className="sm:col-span-2"><label className="label">Roles</label>
                <div className="flex flex-wrap gap-2">{roles.map((r) => (
                  <label key={r.id} className={`cursor-pointer rounded-full px-3 py-1 text-sm ring-1 ${edit.roles.includes(r.name) ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-slate-200'}`}>
                    <input type="checkbox" className="hidden" checked={edit.roles.includes(r.name)} onChange={() => setEdit({ ...edit, roles: edit.roles.includes(r.name) ? edit.roles.filter((x) => x !== r.name) : [...edit.roles, r.name] })} />{r.name}
                  </label>
                ))}</div></div>
            )}
            {edit.userType === 'STUDENT' && (
              <>
                <div><label className="label">Student number</label><input className="input" value={edit.studentNo} onChange={set('studentNo')} /></div>
                <div><label className="label">Major</label><input className="input" value={edit.major} onChange={set('major')} /></div>
                <div><label className="label">Academic year</label><input type="number" min="1" max="7" className="input" value={edit.academicYear} onChange={set('academicYear')} /></div>
                <div><label className="label">GPA</label><input type="number" step="0.01" min="0" max="4" className="input" value={edit.gpa} onChange={set('gpa')} /></div>
                <div className="sm:col-span-2"><label className="label">Academic advisor</label><select className="input" value={edit.advisorId} onChange={set('advisorId')}><option value="">—</option>{faculty.map((f) => <option key={f.id} value={f.id}>{f.title} {f.full_name}</option>)}</select></div>
              </>
            )}
            <div><label className="label">{edit.id ? 'New password (optional)' : 'Password (optional)'}</label><input type="password" className="input" value={edit.password} onChange={set('password')} placeholder={edit.id ? '' : 'Leave empty to generate one'} /></div>
            {edit.id && <div><label className="label">{t('status')}</label><select className="input" value={edit.status} onChange={set('status')}><option>ACTIVE</option><option>INACTIVE</option></select></div>}
          </div>
        )}
      </Modal>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import users from CSV" footer={<button className="btn-secondary" onClick={() => setImportOpen(false)}>{t('close')}</button>}>
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">Columns: <code className="rounded bg-slate-100 px-1 text-xs">full_name, email, user_type, department, title, roles, student_no, major, academic_year, advisor_email, password</code>. Separate several roles with “|”.</p>
          <a className="text-brand-600 underline" href={`data:text/csv;charset=utf-8,${encodeURIComponent('full_name,email,user_type,department,title,roles,student_no,major,academic_year,advisor_email,password\nSara Ali,sara.ali@std.asu.edu.jo,STUDENT,Computer Science,,,202410001,Computer Science,1,ahmad.khalil@asu.edu.jo,\nFadi Issa,fadi.issa@asu.edu.jo,FACULTY,Software Engineering,Dr.,ADVISOR|INSTRUCTOR,,,,,\n')}`} download="users-template.csv">Download a template</a>
          <input type="file" accept=".csv,text/csv" className="block w-full text-sm" onChange={(e) => e.target.files[0] && doImport(e.target.files[0])} />
          {importResult?.error && <Alert tone="error">{importResult.error}</Alert>}
          {importResult?.created && (
            <Alert tone={importResult.errors.length ? 'warning' : 'success'}>
              Imported {importResult.created.length} user(s).
              {importResult.created.filter((c) => c.tempPassword).map((c) => <div key={c.email} className="font-mono text-xs">{c.email}: {c.tempPassword}</div>)}
              {importResult.errors.map((er) => <div key={er.row} className="text-xs">Row {er.row} ({er.email || '—'}): {er.error}</div>)}
            </Alert>
          )}
        </div>
      </Modal>
    </>
  );
}
