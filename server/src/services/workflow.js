// Workflow routing engine ("the brain"): decides who must act on a request,
// moves it between steps and finishes it.
const db = require('../db');
const audit = require('./audit');
const { notify, notifyMany } = require('./notify');
const { HttpError } = require('../utils/errors');

const today = () => new Date().toISOString().slice(0, 10);

async function getSteps(workflowId, trx = db) {
  return trx('workflow_steps').where({ workflow_id: workflowId }).orderBy('step_order', 'asc');
}

/** Finds the approver for a step. Returns { assigneeId } or { roleId } (any holder of the role). */
async function resolveApprover(step, request, trx = db) {
  const profile = await trx('student_profiles').where({ user_id: request.student_id }).first();
  const student = await trx('users').where({ id: request.student_id }).first();
  switch (step.approver_rule) {
    case 'STUDENT_ADVISOR':
      if (!profile?.advisor_id) throw new HttpError(422, 'No academic advisor is assigned to this student. Please contact the administrator.');
      return { assigneeId: profile.advisor_id };
    case 'DEPT_HEAD': {
      const dept = student?.department_id ? await trx('departments').where({ id: student.department_id }).first() : null;
      if (!dept?.head_id) throw new HttpError(422, 'The student\'s department has no head assigned. Please contact the administrator.');
      return { assigneeId: dept.head_id };
    }
    case 'FIXED_USER':
      if (!step.fixed_user_id) throw new HttpError(422, 'This workflow step has no approver configured.');
      return { assigneeId: step.fixed_user_id };
    case 'FIELD_USER': {
      const id = Number((request.form_data || {})[step.field_key]);
      const user = id ? await trx('users').where({ id, user_type: 'FACULTY', status: 'ACTIVE' }).first() : null;
      if (!user) throw new HttpError(422, 'Please choose a valid faculty member in the form.');
      return { assigneeId: user.id };
    }
    case 'ROLE':
      if (!step.role_id) throw new HttpError(422, 'This workflow step has no role configured.');
      return { assigneeId: null, roleId: step.role_id };
    default:
      throw new HttpError(500, 'Unknown approver rule');
  }
}

async function roleHolders(roleId, trx = db) {
  return trx('user_roles').join('users', 'users.id', 'user_roles.user_id').where({ role_id: roleId, 'users.status': 'ACTIVE' }).pluck('users.id');
}

/** Puts the request on a given step and tells the approver(s). */
async function moveToStep(request, step, trx) {
  const { assigneeId, roleId } = await resolveApprover(step, request, trx);
  await trx('requests').where({ id: request.id }).update({
    status: 'IN_PROGRESS',
    current_step_id: step.id,
    assignee_id: assigneeId,
    step_started_at: trx.fn.now(),
    reminder_sent: false,
    updated_at: trx.fn.now(),
  });
  const form = await trx('form_templates').where({ id: request.form_id }).first();
  const payload = {
    title: 'Request waiting for your approval',
    message: `${form.title} (${request.reference_no}) is waiting for your decision at step "${step.step_name}".`,
    link: `/inbox/${request.id}`,
  };
  const targets = assigneeId ? [assigneeId] : await roleHolders(roleId, trx);
  // Delegates of the approver(s) are told as well.
  const delegates = await trx('delegations')
    .whereIn('delegator_id', targets)
    .where('is_active', true)
    .where('start_date', '<=', today())
    .where('end_date', '>=', today())
    .pluck('delegate_id');
  return { notifyIds: [...targets, ...delegates], payload };
}

/** Called when a student submits a new request. */
async function start(requestId, userId, ip) {
  let pending;
  await db.transaction(async (trx) => {
    const request = await trx('requests').where({ id: requestId }).forUpdate().first();
    const form = await trx('form_templates').where({ id: request.form_id }).first();
    if (!form.workflow_id) throw new HttpError(422, 'This form has no workflow yet.');
    const [first] = await getSteps(form.workflow_id, trx);
    if (!first) throw new HttpError(422, 'This form\'s workflow has no steps.');
    await trx('requests').where({ id: requestId }).update({ submitted_at: trx.fn.now() });
    pending = await moveToStep(request, first, trx);
    await audit.record({ userId, requestId, action: 'REQUEST_SUBMITTED', details: { reference: request.reference_no, step: first.step_name }, ip }, trx);
  });
  await notifyMany(pending.notifyIds, pending.payload);
}

/** Active delegations where `userId` acts for someone else today. */
async function delegatorsFor(userId, trx = db) {
  return trx('delegations')
    .where({ delegate_id: userId, is_active: true })
    .where('start_date', '<=', today())
    .where('end_date', '>=', today())
    .pluck('delegator_id');
}

async function rolesOf(userIds, trx = db) {
  if (!userIds.length) return [];
  return trx('user_roles').whereIn('user_id', userIds).distinct().pluck('role_id');
}

/** Can `user` act on the current step? Returns { allowed, onBehalfOfId }. */
async function permission(user, request, trx = db) {
  if (request.status !== 'IN_PROGRESS' || !request.current_step_id) return { allowed: false };
  const step = await trx('workflow_steps').where({ id: request.current_step_id }).first();
  if (request.assignee_id) {
    if (request.assignee_id === user.id) return { allowed: true, step };
    const delegators = await delegatorsFor(user.id, trx);
    if (delegators.includes(request.assignee_id)) return { allowed: true, step, onBehalfOfId: request.assignee_id };
    return { allowed: false };
  }
  // ROLE step: any holder of the role, or a delegate of a holder.
  const myRoles = await rolesOf([user.id], trx);
  if (myRoles.includes(step.role_id)) return { allowed: true, step };
  const delegators = await delegatorsFor(user.id, trx);
  for (const d of delegators) {
    if ((await rolesOf([d], trx)).includes(step.role_id)) return { allowed: true, step, onBehalfOfId: d };
  }
  return { allowed: false };
}

/** Query builder for the approver's inbox. */
async function inboxQuery(user) {
  const delegators = await delegatorsFor(user.id);
  const myIds = [user.id, ...delegators];
  const roleIds = await rolesOf(myIds);
  const query = db('requests')
    .join('workflow_steps as s', 's.id', 'requests.current_step_id')
    .where('requests.status', 'IN_PROGRESS')
    .andWhere((q) => {
      q.whereIn('requests.assignee_id', myIds);
      if (roleIds.length) q.orWhere((q2) => q2.whereNull('requests.assignee_id').whereIn('s.role_id', roleIds));
    });
  return { query }; // wrapped so `await` does not run the query early
}

async function lockAndCheck(trx, requestId, user) {
  const request = await trx('requests').where({ id: requestId }).forUpdate().first();
  if (!request) throw new HttpError(404, 'Request not found');
  const perm = await permission(user, request, trx);
  if (!perm.allowed) throw new HttpError(403, 'This request is not waiting for your decision');
  return { request, ...perm };
}

/** Approve and sign. Returns { completed } — when true the caller generates the final PDF. */
async function approve(requestId, user, comment, ip) {
  let pending = null;
  let completed = false;
  await db.transaction(async (trx) => {
    const { request, step, onBehalfOfId } = await lockAndCheck(trx, requestId, user);
    const signature = await trx('signatures').where({ user_id: user.id, is_active: true }).orderBy('id', 'desc').first();
    if (!signature) throw new HttpError(422, 'Please create your signature first (My Signature page).');
    await trx('approvals').insert({
      request_id: request.id,
      step_id: step.id,
      approver_id: user.id,
      on_behalf_of_id: onBehalfOfId || null,
      signature_id: signature.id,
      action: 'APPROVE',
      comment: comment || null,
      ip_address: ip,
    });
    await audit.record({ userId: user.id, requestId, action: 'REQUEST_APPROVED', details: { step: step.step_name, onBehalfOfId: onBehalfOfId || null }, ip }, trx);

    const form = await trx('form_templates').where({ id: request.form_id }).first();
    const steps = await getSteps(form.workflow_id, trx);
    const next = steps.find((s) => s.step_order > step.step_order);
    if (next) {
      pending = await moveToStep(request, next, trx);
    } else {
      completed = true;
      await trx('requests').where({ id: requestId }).update({
        status: 'APPROVED',
        current_step_id: null,
        assignee_id: null,
        completed_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
    }
  });
  if (pending) await notifyMany(pending.notifyIds, pending.payload);
  return { completed };
}

async function decline(requestId, user, action, comment, ip) {
  if (!comment || !comment.trim()) throw new HttpError(400, 'A comment is required');
  let request;
  await db.transaction(async (trx) => {
    const checked = await lockAndCheck(trx, requestId, user);
    request = checked.request;
    await trx('approvals').insert({
      request_id: request.id,
      step_id: checked.step.id,
      approver_id: user.id,
      on_behalf_of_id: checked.onBehalfOfId || null,
      action,
      comment,
      ip_address: ip,
    });
    const status = action === 'REJECT' ? 'REJECTED' : 'RETURNED';
    await trx('requests').where({ id: requestId }).update({
      status,
      // keep current_step_id on RETURN so resubmission goes back to the same step
      current_step_id: action === 'REJECT' ? null : request.current_step_id,
      assignee_id: null,
      completed_at: action === 'REJECT' ? trx.fn.now() : null,
      updated_at: trx.fn.now(),
    });
    await audit.record({ userId: user.id, requestId, action: action === 'REJECT' ? 'REQUEST_REJECTED' : 'REQUEST_RETURNED', details: { step: checked.step.step_name, comment }, ip }, trx);
  });
  const form = await db('form_templates').where({ id: request.form_id }).first();
  await notify(request.student_id, {
    title: action === 'REJECT' ? 'Request rejected' : 'Request returned for correction',
    message: `${form.title} (${request.reference_no}) was ${action === 'REJECT' ? 'rejected' : 'returned to you for correction'}. Comment: ${comment}`,
    link: `/requests/${request.id}`,
  });
}

/** Student resubmits a RETURNED request: it goes back to the step that returned it. */
async function resubmit(requestId, userId, ip) {
  let pending;
  await db.transaction(async (trx) => {
    const request = await trx('requests').where({ id: requestId }).forUpdate().first();
    const step = await trx('workflow_steps').where({ id: request.current_step_id }).first();
    pending = await moveToStep(request, step, trx);
    await audit.record({ userId, requestId, action: 'REQUEST_RESUBMITTED', details: { step: step.step_name }, ip }, trx);
  });
  await notifyMany(pending.notifyIds, pending.payload);
}

module.exports = { start, approve, decline, resubmit, permission, inboxQuery, resolveApprover, getSteps, delegatorsFor };
