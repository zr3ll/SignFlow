import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import api, { errorMessage } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Alert, PageHeader, PageLoader, useToast } from '../../components/ui';
import Icon from '../../components/Icon';

const RULES = [
  ['STUDENT_ADVISOR', "Student's academic advisor"],
  ['DEPT_HEAD', "Head of the student's department"],
  ['ROLE', 'Anyone holding a role'],
  ['FIXED_USER', 'A specific person'],
  ['FIELD_USER', 'Faculty member chosen in the form'],
];
let uid = 0;
const newStep = () => ({ uid: `n${uid += 1}`, stepName: '', approverRule: 'STUDENT_ADVISOR', roleId: '', fixedUserId: '', fieldKey: '', dueHours: 48 });

function StepCard({ step, index, roles, faculty, onChange, onRemove, problem }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.uid });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const set = (k) => (e) => onChange({ ...step, [k]: e.target.value });
  return (
    <div ref={setNodeRef} style={style} className={`card relative flex gap-3 p-4 ${isDragging ? 'z-10 shadow-lg ring-2 ring-brand-300' : ''} ${problem ? 'border-red-300' : ''}`}>
      <button className="flex cursor-grab touch-none flex-col items-center gap-1 text-slate-400 active:cursor-grabbing" {...attributes} {...listeners} aria-label="Drag to reorder">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">{index + 1}</span>
        <Icon name="grip" className="h-5 w-5" />
      </button>
      <div className="grid flex-1 gap-3 sm:grid-cols-2">
        <div><label className="label">Step name</label><input className="input" value={step.stepName} onChange={set('stepName')} placeholder="e.g. Head of department" /></div>
        <div><label className="label">Who approves</label><select className="input" value={step.approverRule} onChange={set('approverRule')}>{RULES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        {step.approverRule === 'ROLE' && <div><label className="label">Role</label><select className="input" value={step.roleId || ''} onChange={set('roleId')}><option value="">—</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>}
        {step.approverRule === 'FIXED_USER' && <div><label className="label">Person</label><select className="input" value={step.fixedUserId || ''} onChange={set('fixedUserId')}><option value="">—</option>{faculty.map((f) => <option key={f.id} value={f.id}>{f.title} {f.full_name}</option>)}</select></div>}
        {step.approverRule === 'FIELD_USER' && <div><label className="label">Form field key</label><input className="input font-mono" value={step.fieldKey || ''} onChange={set('fieldKey')} placeholder="instructor" /></div>}
        <div><label className="label">Due within (hours)</label><input type="number" min="1" className="input" value={step.dueHours} onChange={set('dueHours')} /></div>
        {problem && <p className="error-text sm:col-span-2">{problem}</p>}
      </div>
      <button className="btn-ghost btn-sm absolute end-2 top-2 text-red-600" onClick={onRemove} aria-label="Remove step">✕</button>
    </div>
  );
}

export default function WorkflowBuilder() {
  const { id } = useParams();
  const isNew = id === 'new';
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [wf, setWf] = useState(null);
  const [roles, setRoles] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [error, setError] = useState('');
  const [problems, setProblems] = useState({});
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  useEffect(() => {
    api.get('/admin/roles').then((r) => setRoles(r.data));
    api.get('/admin/users', { params: { type: 'FACULTY' } }).then((r) => setFaculty(r.data));
    if (isNew) setWf({ name: '', steps: [newStep()], forms: [] });
    else api.get(`/admin/workflows/${id}`).then(({ data }) => setWf({
      name: data.name, version: data.version, forms: data.forms,
      steps: data.steps.map((s) => ({ uid: `s${s.id}`, stepName: s.step_name, approverRule: s.approver_rule, roleId: s.role_id || '', fixedUserId: s.fixed_user_id || '', fieldKey: s.field_key || '', dueHours: s.due_hours })),
    }));
  }, [id, isNew]);
  if (!wf) return <PageLoader />;

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const from = wf.steps.findIndex((s) => s.uid === active.id);
    const to = wf.steps.findIndex((s) => s.uid === over.id);
    setWf({ ...wf, steps: arrayMove(wf.steps, from, to) });
  };
  const save = async () => {
    setError(''); setProblems({});
    const body = { name: wf.name, steps: wf.steps.map(({ uid: _u, ...s }) => ({ ...s, roleId: s.roleId || null, fixedUserId: s.fixedUserId || null, fieldKey: s.fieldKey || null })) };
    try {
      if (isNew) await api.post('/admin/workflows', body); else await api.put(`/admin/workflows/${id}`, body);
      toast(t('save')); navigate('/admin/workflows');
    } catch (e) {
      setError(errorMessage(e));
      const d = e.response?.data?.details;
      if (d && !Array.isArray(d)) setProblems(d);
    }
  };

  return (
    <>
      <PageHeader title={isNew ? 'New workflow' : `${t('edit')}: ${wf.name}`}
        subtitle={isNew ? 'Add the approval steps in order.' : `Saving creates version ${wf.version + 1}. Requests already in progress keep the current steps.`}
        actions={<><Link to="/admin/workflows" className="btn-secondary">{t('cancel')}</Link><button className="btn-primary" onClick={save}>{t('save')}</button></>} />
      {error && <div className="mb-4"><Alert tone="error">{error}</Alert></div>}
      <div className="card card-pad mb-6"><label className="label">Workflow name</label><input className="input" value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} placeholder="e.g. Field training approval" /></div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={wf.steps.map((s) => s.uid)} strategy={verticalListSortingStrategy}>
          <div className="space-y-3">
            {wf.steps.map((s, i) => (
              <div key={s.uid}>
                {i > 0 && <div className="flex justify-center py-1 text-slate-300">↓</div>}
                <StepCard step={s} index={i} roles={roles} faculty={faculty} problem={problems[i]}
                  onChange={(v) => setWf({ ...wf, steps: wf.steps.map((x) => (x.uid === s.uid ? v : x)) })}
                  onRemove={() => setWf({ ...wf, steps: wf.steps.filter((x) => x.uid !== s.uid) })} />
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <button className="btn-secondary mt-4 w-full border-dashed" onClick={() => setWf({ ...wf, steps: [...wf.steps, newStep()] })}><Icon name="plus" className="h-4 w-4" />Add step</button>
    </>
  );
}
