const pool = require('../config/db');

let ready = false;

async function ensureClassroomTeachersTable() {
  if (ready) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS classroom_teachers (
      classroom_id INT NOT NULL,
      teacher_id INT NOT NULL,
      PRIMARY KEY (classroom_id, teacher_id),
      CONSTRAINT fk_ct_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
      CONSTRAINT fk_ct_teacher FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.execute(`
    INSERT IGNORE INTO classroom_teachers (classroom_id, teacher_id)
    SELECT id, homeroom_teacher_id
    FROM classrooms
    WHERE homeroom_teacher_id IS NOT NULL
  `);
  ready = true;
}

module.exports = { ensureClassroomTeachersTable };
