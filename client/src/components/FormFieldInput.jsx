import { useI18n } from '../lib/i18n';
import { Field } from './ui';

/** Renders one dynamic form field defined by the administrator. */
export default function FormFieldInput({ field, value, onChange, error, faculty = [] }) {
  const { pick, lang } = useI18n();
  const id = `f_${field.key}`;
  const cls = `input ${error ? 'input-error' : ''}`;
  let control;
  switch (field.field_type) {
    case 'textarea':
      control = <textarea id={id} rows={3} className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
      break;
    case 'number':
      control = <input id={id} type="number" step="any" className={cls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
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
    <Field label={pick(field.label, field.label_ar)} htmlFor={id} required={field.is_required} error={error}
      help={lang === 'en' ? field.label_ar : field.label}>
      {control}
    </Field>
  );
}
