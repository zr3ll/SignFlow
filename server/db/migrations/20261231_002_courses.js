/**
 * Courses offered by the faculty. Students pick a course from this list
 * (searchable, sorted A to Z) instead of typing its code and name.
 */
exports.up = (knex) => knex.schema.createTable('courses', (t) => {
  t.increments('id');
  t.string('code', 20).notNullable().unique();     // e.g. CS201
  t.string('name').notNullable();                  // e.g. Data Structures
  t.string('name_ar');
  t.integer('credit_hours').notNullable().defaultTo(3);
  t.integer('department_id').references('departments.id').onDelete('SET NULL');
  t.boolean('is_active').notNullable().defaultTo(true);
});

exports.down = (knex) => knex.schema.dropTableIfExists('courses');
