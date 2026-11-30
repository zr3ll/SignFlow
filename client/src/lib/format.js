export function fmtDate(d, lang = 'en', withTime = true) {
  if (!d) return '—';
  return new Date(d).toLocaleString(lang === 'ar' ? 'ar-JO' : 'en-GB', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}

export function timeAgo(d, t) {
  if (!d) return '';
  const mins = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (mins < 1) return t('justNow');
  if (mins < 60) return t('minutesAgo', { n: mins });
  const h = Math.round(mins / 60);
  if (h < 24) return t('hoursAgo', { n: h });
  return t('daysAgo', { n: Math.round(h / 24) });
}

export const fullName = (u) => (u ? `${u.title ? `${u.title} ` : ''}${u.full_name || u.name || ''}` : '');
export const fileSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
