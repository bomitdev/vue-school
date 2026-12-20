const pool = require('./config/db');
const bcrypt = require('bcryptjs');

async function migrate() {
  const conn = await pool.getConnection();
  try {
    console.log('Running multi-teacher migration...');

    // Helper to check if a column exists
    async function hasColumn(table, column) {
      const [rows] = await conn.execute(
        `SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, column]
      );
      return rows[0].cnt > 0;
    }

    if (!(await hasColumn('teachers', 'is_active'))) {
      await conn.query('ALTER TABLE teachers ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role');
      console.log('Added teachers.is_active');
    }

    if (!(await hasColumn('teachers', 'approval_status'))) {
      await conn.query("ALTER TABLE teachers ADD COLUMN approval_status VARCHAR(20) NOT NULL DEFAULT 'approved' AFTER is_active");
      await conn.query("UPDATE teachers SET approval_status = CASE WHEN is_active = 1 THEN 'approved' ELSE 'suspended' END");
      console.log('Added teachers.approval_status');
    }

    if (!(await hasColumn('attendances', 'recorded_by'))) {
      await conn.query(`
        ALTER TABLE attendances
        ADD COLUMN recorded_by INT DEFAULT NULL AFTER note,
        ADD CONSTRAINT fk_attendance_teacher FOREIGN KEY (recorded_by) REFERENCES teachers(id) ON DELETE SET NULL
      `);
      console.log('Added attendances.recorded_by');
    }

    if (!(await hasColumn('student_scores', 'recorded_by'))) {
      await conn.query(`
        ALTER TABLE student_scores
        ADD COLUMN recorded_by INT DEFAULT NULL AFTER score,
        ADD CONSTRAINT fk_score_teacher FOREIGN KEY (recorded_by) REFERENCES teachers(id) ON DELETE SET NULL
      `);
      console.log('Added student_scores.recorded_by');
    }

    if (!(await hasColumn('development_evals', 'recorded_by'))) {
      await conn.query(`
        ALTER TABLE development_evals
        ADD COLUMN recorded_by INT DEFAULT NULL AFTER teacher_comment,
        ADD CONSTRAINT fk_eval_teacher FOREIGN KEY (recorded_by) REFERENCES teachers(id) ON DELETE SET NULL
      `);
      console.log('Added development_evals.recorded_by');
    }

    // Upgrade default teacher to admin so current user can manage teachers right away
    await conn.execute(
      `UPDATE teachers SET role = 'admin', position_title = 'ครูประจำชั้น ป.4/1 (ผู้ดูแลระบบ)' WHERE username = 'teacher'`
    );

    const [[firstTeacher]] = await conn.query('SELECT id FROM teachers ORDER BY id ASC LIMIT 1');
    if (firstTeacher) {
      await conn.execute('UPDATE attendances SET recorded_by = ? WHERE recorded_by IS NULL', [firstTeacher.id]);
      await conn.execute('UPDATE student_scores SET recorded_by = ? WHERE recorded_by IS NULL', [firstTeacher.id]);
      await conn.execute('UPDATE development_evals SET recorded_by = ? WHERE recorded_by IS NULL', [firstTeacher.id]);
    }

    // Add 2 sample colleague teachers if not present
    const sampleTeachers = [
      ['kru_malee', 'ครูมาลี ศรีสวัสดิ์', 'ครูประจำชั้น ป.4/2', 'teacher'],
      ['kru_somchai', 'ครูสมชาย ใจดี', 'ครูผู้สอนคณิตศาสตร์-วิทยาศาสตร์', 'teacher']
    ];
    const hash = await bcrypt.hash('123456', 10);
    for (const [uname, fname, pos, role] of sampleTeachers) {
      const [exists] = await conn.execute('SELECT id FROM teachers WHERE username = ?', [uname]);
      if (exists.length === 0) {
        await conn.execute(
          `INSERT INTO teachers (username, password_hash, full_name, position_title, role, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [uname, hash, fname, pos, role]
        );
        console.log(`Seeded colleague teacher: ${uname}`);
      }
    }

    console.log('Multi-teacher migration completed successfully!');
  } finally {
    conn.release();
    process.exit(0);
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
