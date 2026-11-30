import { useI18n } from '../lib/i18n';
import { fmtDate } from '../lib/format';
import Icon from './Icon';
import { StatusBadge } from './ui';

/** Horizontal/vertical stepper showing each workflow step and its state. */
export function StepProgress({ steps, approvals, request }) {
  const { t } = useI18n();
  const latest = {};
  approvals.forEach((a) => { latest[a.step_order] = a; });
  const current = steps.find((s) => s.id === request.current_step_id);
  return (
    <ol className="flex flex-col gap-0 sm:flex-row sm:gap-2">
      {steps.map((s, i) => {
        const a = latest[s.step_order];
        const done = a?.action === 'APPROVE' && !(current && s.step_order >= current.step_order && request.status !== 'APPROVED');
        const isCurrent = current?.id === s.id;
        const failed = a && a.action !== 'APPROVE' && (request.status === 'REJECTED' || (request.status === 'RETURNED' && isCurrent));
        let tone = 'border-slate-200 bg-white text-slate-400';
        if (done) tone = 'border-emerald-500 bg-emerald-500 text-white';
        if (isCurrent && request.status === 'IN_PROGRESS') tone = 'border-sky-500 bg-sky-50 text-sky-700 ring-4 ring-sky-100';
        if (failed) tone = request.status === 'REJECTED' ? 'border-red-500 bg-red-500 text-white' : 'border-amber-500 bg-amber-500 text-white';
        return (
          <li key={s.id} className="flex flex-1 items-start gap-3 sm:flex-col sm:items-center sm:text-center">
            <div className="flex flex-col items-center sm:w-full sm:flex-row">
              <div className={`hidden h-0.5 flex-1 sm:block ${i === 0 ? 'opacity-0' : done || isCurrent ? 'bg-emerald-400' : 'bg-slate-200'}`} />
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold ${tone}`}>
                {done ? <Icon name="check" className="h-4 w-4" /> : failed ? <Icon name={request.status === 'REJECTED' ? 'x' : 'undo'} className="h-4 w-4" /> : i + 1}
              </div>
              <div className={`hidden h-0.5 flex-1 sm:block ${i === steps.length - 1 ? 'opacity-0' : done ? 'bg-emerald-400' : 'bg-slate-200'}`} />
              {i < steps.length - 1 && <div className="h-6 w-0.5 bg-slate-200 sm:hidden" />}
            </div>
            <div className="pb-3 sm:pb-0 sm:pt-2">
              <div className="text-sm font-medium text-slate-800">{s.step_name}</div>
              {a && done && <div className="text-xs text-slate-500">{a.approver_name}<br />{fmtDate(a.acted_at)}</div>}
              {isCurrent && request.status === 'IN_PROGRESS' && <div className="text-xs font-medium text-sky-700">{t('waitingFor')}…</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Vertical history of every decision with comments. */
export function History({ approvals, request }) {
  const { t } = useI18n();
  const items = [
    request.submitted_at && { key: 'sub', title: t('submitted'), at: request.submitted_at, tone: 'bg-brand-500' },
    ...approvals.map((a) => ({
      key: a.id,
      title: `${a.step_name} — ${a.approver_title ? `${a.approver_title} ` : ''}${a.approver_name}`,
      sub: a.on_behalf_name ? t('onBehalfOf', { name: a.on_behalf_name }) : null,
      at: a.acted_at,
      badge: a.action,
      comment: a.comment,
      tone: a.action === 'APPROVE' ? 'bg-emerald-500' : a.action === 'REJECT' ? 'bg-red-500' : 'bg-amber-500',
    })),
  ].filter(Boolean);
  return (
    <ol className="relative ms-2 border-s border-slate-200">
      {items.map((i) => (
        <li key={i.key} className="mb-5 ms-5">
          <span className={`absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full ring-4 ring-white ${i.tone}`} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-800">{i.title}</span>
            {i.badge && <StatusBadge status={i.badge} />}
          </div>
          {i.sub && <div className="text-xs text-slate-500">{i.sub}</div>}
          <div className="text-xs text-slate-500">{fmtDate(i.at)}</div>
          {i.comment && <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">“{i.comment}”</p>}
        </li>
      ))}
    </ol>
  );
}
