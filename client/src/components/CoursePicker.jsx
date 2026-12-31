import { useMemo, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';

const labelOf = (c) => `${c.code} ${c.name}`;

/**
 * Course picker: the student types to search (by code or name) or scrolls the
 * list, which is sorted A to Z and grouped by first letter.
 * multiple = false: value is one course label ("CS201 Data Structures").
 * multiple = true:  value is an array of course labels.
 */
export default function CoursePicker({ id, courses = [], value, onChange, multiple = false, invalid = false }) {
  const { lang } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const closeTimer = useRef(null);
  const selected = multiple ? (Array.isArray(value) ? value : []) : (value ? [value] : []);

  // Sorted A to Z by name, filtered by the search text, grouped by first letter.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...courses]
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((c) => !q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.name_ar || '').includes(query.trim()));
    const out = [];
    for (const c of list) {
      const letter = c.name[0].toUpperCase();
      if (!out.length || out[out.length - 1].letter !== letter) out.push({ letter, items: [] });
      out[out.length - 1].items.push(c);
    }
    return out;
  }, [courses, query]);

  const choose = (c) => {
    const l = labelOf(c);
    if (multiple) onChange(selected.includes(l) ? selected.filter((x) => x !== l) : [...selected, l]);
    else { onChange(l); setOpen(false); }
    setQuery('');
  };
  const remove = (l) => onChange(multiple ? selected.filter((x) => x !== l) : '');

  return (
    <div className="relative">
      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {selected.map((l) => (
            <span key={l} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-800">
              {l}
              <button type="button" className="ms-1 text-brand-600 hover:text-red-600" aria-label={`Remove ${l}`} onClick={() => remove(l)}>×</button>
            </span>
          ))}
        </div>
      )}
      <input
        id={id}
        className={`input ${invalid ? 'input-error' : ''}`}
        placeholder={lang === 'ar' ? 'ابحث برمز المادة أو اسمها' : 'Search by course code or name, or pick from the list'}
        value={query}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}_list`}
        autoComplete="off"
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => { clearTimeout(closeTimer.current); setOpen(true); }}
        onBlur={() => { closeTimer.current = setTimeout(() => setOpen(false), 150); }}
      />
      {open && (
        <div id={`${id}_list`} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {groups.length === 0 && <div className="px-3 py-2 text-sm text-slate-500">No course matches “{query}”.</div>}
          {groups.map((g) => (
            <div key={g.letter}>
              <div className="sticky top-0 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500">{g.letter}</div>
              {g.items.map((c) => {
                const l = labelOf(c);
                const on = selected.includes(l);
                return (
                  <button type="button" role="option" aria-selected={on} key={c.id}
                    className={`flex w-full items-center justify-between px-3 py-2 text-start text-sm hover:bg-brand-50 ${on ? 'font-medium text-brand-700' : 'text-slate-800'}`}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => choose(c)}>
                    <span><span className="font-mono text-slate-500">{c.code}</span> {lang === 'ar' && c.name_ar ? c.name_ar : c.name}</span>
                    {on && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
