/**
 * SignFlow initial schema (PostgreSQL).
 * Mirrors the provisional ER diagram in the GP1 report (Figure 8).
 */
exports.up = async function up(knex) {
  await knex.schema.createTable('roles', (t) => {
    t.increments('id');
    t.string('name').notNullable().unique(); // ADMIN, ADVISOR, INSTRUCTOR, DEPT_HEAD, DEAN, REGISTRAR
    t.string('description');
  });

  await knex.schema.createTable('departments', (t) => {
    t.increments('id');
    t.string('name').notNullable();
    t.string('name_ar');
    t.string('faculty').notNullable();
    t.integer('head_id'); // FK added after users exists
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('users', (t) => {
    t.increments('id');
    t.string('full_name').notNullable();
    t.string('full_name_ar');
    t.string('email').notNullable().unique();
    t.string('password_hash').notNullable();
    t.string('phone');
    t.enu('user_type', ['STUDENT', 'FACULTY', 'ADMIN'], { useNative: true, enumName: 'user_type' }).notNullable();
    t.string('title');
    t.enu('status', ['ACTIVE', 'INACTIVE'], { useNative: true, enumName: 'user_status' }).notNullable().defaultTo('ACTIVE');
    t.integer('department_id').references('departments.id').onDelete('SET NULL');
    t.integer('failed_logins').notNullable().defaultTo(0);
    t.timestamp('locked_until');
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.alterTable('departments', (t) => {
    t.foreign('head_id').references('users.id').onDelete('SET NULL');
  });

  await knex.schema.createTable('user_roles', (t) => {
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.integer('role_id').notNullable().references('roles.id').onDelete('CASCADE');
    t.primary(['user_id', 'role_id']);
  });

  await knex.schema.createTable('student_profiles', (t) => {
    t.integer('user_id').primary().references('users.id').onDelete('CASCADE');
    t.string('student_no').notNullable().unique();
    t.string('major').notNullable();
    t.integer('academic_year').notNullable();
    t.decimal('gpa', 3, 2);
    t.integer('advisor_id').references('users.id').onDelete('SET NULL');
  });

  await knex.schema.createTable('signatures', (t) => {
    t.increments('id');
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.string('image_path').notNullable();
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('uploaded_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('delegations', (t) => {
    t.increments('id');
    t.integer('delegator_id').notNullable().references('users.id').onDelete('CASCADE');
    t.integer('delegate_id').notNullable().references('users.id').onDelete('CASCADE');
    t.date('start_date').notNullable();
    t.date('end_date').notNullable();
    t.boolean('is_active').notNullable().defaultTo(true);
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('workflows', (t) => {
    t.increments('id');
    t.string('name').notNullable();
    t.integer('version').notNullable().defaultTo(1);
    t.integer('created_by').references('users.id').onDelete('SET NULL');
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('workflow_steps', (t) => {
    t.increments('id');
    t.integer('workflow_id').notNullable().references('workflows.id').onDelete('CASCADE');
    t.integer('step_order').notNullable();
    t.string('step_name').notNullable();
    t.enu('approver_rule', ['STUDENT_ADVISOR', 'DEPT_HEAD', 'ROLE', 'FIXED_USER', 'FIELD_USER'], {
      useNative: true,
      enumName: 'approver_rule',
    }).notNullable();
    t.integer('role_id').references('roles.id');
    t.integer('fixed_user_id').references('users.id');
    t.string('field_key'); // FIELD_USER: key of the form field holding a faculty user id
    t.integer('due_hours').notNullable().defaultTo(48);
    t.unique(['workflow_id', 'step_order']);
  });

  await knex.schema.createTable('form_templates', (t) => {
    t.increments('id');
    t.string('code').notNullable(); // stable across versions, e.g. CREDIT_OVERLOAD
    t.string('title').notNullable();
    t.string('title_ar').notNullable();
    t.text('description');
    t.text('description_ar');
    t.text('html_template'); // optional custom paragraph printed on the PDF
    t.integer('version').notNullable().defaultTo(1);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.boolean('needs_attachment').notNullable().defaultTo(false);
    t.integer('workflow_id').references('workflows.id');
    t.timestamp('created_at').defaultTo(knex.fn.now());
    t.unique(['code', 'version']);
  });

  await knex.schema.createTable('form_fields', (t) => {
    t.increments('id');
    t.integer('form_id').notNullable().references('form_templates.id').onDelete('CASCADE');
    t.string('key').notNullable();
    t.string('label').notNullable();
    t.string('label_ar').notNullable();
    t.string('field_type').notNullable(); // text | textarea | number | date | select | faculty
    t.jsonb('options');
    t.boolean('is_required').notNullable().defaultTo(true);
    t.integer('display_order').notNullable();
  });

  await knex.schema.createTable('requests', (t) => {
    t.increments('id');
    t.string('reference_no').notNullable().unique();
    t.integer('student_id').notNullable().references('users.id');
    t.integer('form_id').notNullable().references('form_templates.id');
    t.jsonb('form_data').notNullable().defaultTo('{}');
    t.enu('status', ['DRAFT', 'IN_PROGRESS', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCELLED'], {
      useNative: true,
      enumName: 'request_status',
    }).notNullable().defaultTo('DRAFT');
    t.integer('current_step_id').references('workflow_steps.id');
    t.integer('assignee_id').references('users.id'); // null + ROLE rule = any holder of the role
    t.timestamp('step_started_at');
    t.boolean('reminder_sent').notNullable().defaultTo(false);
    t.timestamp('submitted_at');
    t.timestamp('completed_at');
    t.timestamp('created_at').defaultTo(knex.fn.now());
    t.timestamp('updated_at').defaultTo(knex.fn.now());
    t.index(['status', 'current_step_id']);
    t.index(['assignee_id']);
  });

  await knex.schema.createTable('approvals', (t) => {
    t.increments('id');
    t.integer('request_id').notNullable().references('requests.id').onDelete('CASCADE');
    t.integer('step_id').notNullable().references('workflow_steps.id');
    t.integer('approver_id').notNullable().references('users.id');
    t.integer('on_behalf_of_id').references('users.id');
    t.integer('signature_id').references('signatures.id');
    t.enu('action', ['APPROVE', 'REJECT', 'RETURN'], { useNative: true, enumName: 'approval_action' }).notNullable();
    t.text('comment');
    t.string('ip_address');
    t.timestamp('acted_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('attachments', (t) => {
    t.increments('id');
    t.integer('request_id').notNullable().references('requests.id').onDelete('CASCADE');
    t.string('file_name').notNullable();
    t.string('file_path').notNullable();
    t.string('mime_type').notNullable();
    t.integer('size').notNullable();
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('signed_documents', (t) => {
    t.increments('id');
    t.integer('request_id').notNullable().unique().references('requests.id').onDelete('CASCADE');
    t.string('file_path').notNullable();
    t.string('sha256_hash').notNullable();
    t.string('verification_code').notNullable().unique();
    t.timestamp('generated_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('audit_logs', (t) => {
    t.increments('id');
    t.integer('user_id').references('users.id');
    t.integer('request_id').references('requests.id').onDelete('SET NULL');
    t.string('action').notNullable();
    t.jsonb('details');
    t.string('ip_address');
    t.string('prev_hash').notNullable();
    t.string('hash').notNullable();
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('notifications', (t) => {
    t.increments('id');
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.string('title').notNullable();
    t.text('message').notNullable();
    t.string('link');
    t.string('channel').notNullable().defaultTo('IN_APP');
    t.boolean('is_read').notNullable().defaultTo(false);
    t.timestamp('sent_at').defaultTo(knex.fn.now());
    t.index(['user_id', 'is_read']);
  });

  await knex.schema.createTable('otp_codes', (t) => {
    t.increments('id');
    t.integer('user_id').notNullable().references('users.id').onDelete('CASCADE');
    t.enu('purpose', ['LOGIN', 'SIGN', 'SIGNATURE_UPDATE'], { useNative: true, enumName: 'otp_purpose' }).notNullable();
    t.string('code_hash').notNullable();
    t.timestamp('expires_at').notNullable();
    t.integer('attempts').notNullable().defaultTo(0);
    t.timestamp('used_at');
    t.timestamp('created_at').defaultTo(knex.fn.now());
  });

  // The audit log is append-only: block UPDATE and DELETE at database level.
  await knex.raw(`
    CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs is append-only';
    END;
    $$ LANGUAGE plpgsql;
  `);
  await knex.raw(`
    CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
  `);
};

exports.down = async function down(knex) {
  await knex.raw('DROP TRIGGER IF EXISTS audit_logs_no_update ON audit_logs');
  await knex.raw('DROP FUNCTION IF EXISTS audit_logs_append_only');
  const tables = [
    'otp_codes', 'notifications', 'audit_logs', 'signed_documents', 'attachments', 'approvals', 'requests',
    'form_fields', 'form_templates', 'workflow_steps', 'workflows', 'delegations', 'signatures',
    'student_profiles', 'user_roles',
  ];
  for (const t of tables) await knex.schema.dropTableIfExists(t);
  await knex.raw('ALTER TABLE IF EXISTS departments DROP CONSTRAINT IF EXISTS departments_head_id_foreign');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('departments');
  await knex.schema.dropTableIfExists('roles');
  for (const e of ['user_type', 'user_status', 'approver_rule', 'request_status', 'approval_action', 'otp_purpose']) {
    await knex.raw(`DROP TYPE IF EXISTS ${e}`);
  }
};
