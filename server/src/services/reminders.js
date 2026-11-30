// Sends one reminder when a request waits longer than its step's due time,
// and tells the administrators about it.
const db = require('../db');
const { notifyMany } = require('./notify');

async function sendOverdueReminders() {
  const rows = await db('requests as r').join('workflow_steps as s', 's.id', 'r.current_step_id').join('form_templates as f', 'f.id', 'r.form_id')
    .where('r.status', 'IN_PROGRESS').where('r.reminder_sent', false)
    .whereRaw("r.step_started_at < NOW() - (s.due_hours || ' hours')::interval")
    .select('r.id', 'r.reference_no', 'r.assignee_id', 's.role_id', 's.step_name', 's.due_hours', 'f.title');
  if (!rows.length) return 0;
  const admins = await db('user_roles').join('roles', 'roles.id', 'user_roles.role_id').where('roles.name', 'ADMIN').pluck('user_id');
  for (const r of rows) {
    const targets = r.assignee_id ? [r.assignee_id] : await db('user_roles').where({ role_id: r.role_id }).pluck('user_id');
    await notifyMany(targets, {
      title: 'Reminder: request is overdue',
      message: `${r.title} (${r.reference_no}) has been waiting more than ${r.due_hours} hours at step "${r.step_name}".`,
      link: `/inbox/${r.id}`,
    });
    await notifyMany(admins, { title: 'Overdue request', message: `${r.reference_no} is overdue at step "${r.step_name}".`, link: `/admin/requests` });
    await db('requests').where({ id: r.id }).update({ reminder_sent: true });
  }
  return rows.length;
}

module.exports = { sendOverdueReminders };
