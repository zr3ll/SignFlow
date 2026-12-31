import { useI18n } from '../lib/i18n';
import { Field } from './ui';
import CoursePicker from './CoursePicker';

/** Renders one dynamic form field defined by the administrator. */
export default function FormFieldInput({ field, value, onChange, error, faculty = [], courses = [], gpa }) {
  const { pick, lang } = useI18n();
  const id = `f_${field.key}`;
  const cls = `input ${error ? 'input-error' : ''}`;
  let control;
  switch (field.field_type) {
    case 'textarea':
      control = <textarea id={id} rows={3} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'number': {
      const range = field.options && !Array.isArray(field.options) ? field.options : {};
      control = <input id={id} type="number" step="any" min={range.min ?? undefined} max={range.max ?? undefined} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
      break;
    }
    case 'gpa':
      // Read only: the GPA comes from the student's record, not from the student.
      control = <input id={id} className="input bg-slate-100 text-slate-700" value={gpa ?? '—'} readOnly aria-readonly="true" />;
      break;
    case 'course':
      control = <CoursePicker id={id} courses={courses} value={value} onChange={onChange} invalid={!!error} />;
      break;
    case 'courses':
      control = <CoursePicker id={id} courses={courses} value={value} onChange={onChange} multiple invalid={!!error} />;
      break;
    case 'date':
      control = <input id={id} type="date" className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'select':
      control = (
        <select id={id} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {(field.options || []).map((o) => <option key={o.value} value={o.value}>{pick(o.label, o.labelAr)}</option>)}
        </select>
      );
      break;
    case 'faculty':
      control = (
        <select id={id} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {faculty.map((f) => <option key={f.id} value={f.id}>{f.title ? `${f.title} ` : ''}{f.full_name}</option>)}
        </select>
      );
      break;
    default:
      control = <input id={id} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <Field label={pick(field.label, field.label_ar)} htmlFor={id} required={field.is_required} noMark={field.field_type === 'gpa'} error={error}
      help={lang === 'en' ? field.label_ar : field.label}>
      {control}
    </Field>
  );
}
