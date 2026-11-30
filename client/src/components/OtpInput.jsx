import { useRef } from 'react';

/** Six separate boxes for a one-time code; supports paste. */
export default function OtpInput({ value, onChange, autoFocus }) {
  const refs = useRef([]);
  const digits = (value || '').padEnd(6, ' ').slice(0, 6).split('');
  const set = (i, d) => {
    const next = digits.map((x, j) => (j === i ? d : x)).join('').replace(/\s+$/, '');
    onChange(next.replace(/\s/g, ''));
  };
  return (
    <div className="flex justify-center gap-2" dir="ltr">
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} autoFocus={autoFocus && i === 0} inputMode="numeric" maxLength={1}
          className="h-12 w-11 rounded-lg border border-slate-300 text-center text-lg font-semibold focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          value={d.trim()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '');
            if (!v) return set(i, ' ');
            set(i, v.slice(-1));
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d.trim()) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => {
            const v = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (v) { e.preventDefault(); onChange(v); refs.current[Math.min(v.length, 5)]?.focus(); }
          }}
        />
      ))}
    </div>
  );
}
