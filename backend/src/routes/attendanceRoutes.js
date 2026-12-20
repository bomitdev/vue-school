const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

let schemaReady = false;
async function ensureSubjectAttendanceSchema() {
  if (schemaReady) return;
  const [cols] = await pool.execute(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendances' AND COLUMN_NAME = 'subject_id'`
  );
  if (cols.length === 0) {
    await pool.execute('ALTER TABLE attendances ADD COLUMN subject_id INT NOT NULL DEFAULT 0 AFTER student_id');
  }

  // Ensure a non-unique index on student_id exists before updating unique constraint (for FK safety)
  const [idxRows] = await pool.execute(
    `SELECT INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'attendances'
     GROUP BY INDEX_NAME, NON_UNIQUE`
  );
  const hasStudentIdx = idxRows.some((r) => r.INDEX_NAME === 'idx_att_student');
  if (!hasStudentIdx) {
    await pool.execute('ALTER TABLE attendances ADD INDEX idx_att_student (student_id)');
  }

  const hasNewUnique = idxRows.some((r) => Number(r.NON_UNIQUE) === 0 && r.cols === 'student_id,attendance_date,subject_id');
  if (!hasNewUnique) {
    const oldUnique = idxRows.filter(
      (r) => Number(r.NON_UNIQUE) === 0 && r.INDEX_NAME !== 'PRIMARY' && r.cols === 'student_id,attendance_date'
    );
    for (const u of oldUnique) {
      await pool.execute(`ALTER TABLE attendances DROP INDEX \`${u.INDEX_NAME}\``);
    }
    await pool.execute(
      'ALTER TABLE attendances ADD UNIQUE KEY uq_att_stu_date_sub (student_id, attendance_date, subject_id)'
    );
  }
  schemaReady = true;
}

// GET /api/attendance?classroom_id=1&date=2026-12-17&subject_id=0
router.get('/', authRequired, async (req, res) => {
  try {
    await ensureSubjectAttendanceSchema();
    const { classroom_id, date, subject_id } = req.query;
    if (!classroom_id) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียน' });
    }
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const targetSubjectId = Number(subject_id || 0);

    const [rows] = await pool.execute(`
      SELECT
        s.id AS student_id,
        s.student_code,
        s.student_number,
        s.prefix,
        s.first_name,
        s.last_name,
        a.id AS attendance_id,
        COALESCE(a.status, 'present') AS status,
        COALESCE(a.note, '') AS note,
        t.full_name AS recorded_by_name,
        a.updated_at,
        CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END AS is_recorded
      FROM students s
      LEFT JOIN attendances a ON a.student_id = s.id AND a.attendance_date = ? AND a.subject_id = ?
      LEFT JOIN teachers t ON t.id = a.recorded_by
      WHERE s.classroom_id = ? AND s.is_active = 1
      ORDER BY s.student_number ASC, s.id ASC
    `, [targetDate, targetSubjectId, classroom_id]);

    const isRecorded = rows.some((r) => r.is_recorded === 1);
    const recordedSample = rows.find((r) => r.recorded_by_name) || null;

    res.json({
      date: targetDate,
      classroom_id: Number(classroom_id),
      subject_id: targetSubjectId,
      is_recorded: isRecorded,
      last_recorded_by: recordedSample?.recorded_by_name || null,
      last_updated_at: recordedSample?.updated_at || null,
      students: rows
    });
  } catch (err) {
    console.error('Get attendance error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลเช็คชื่อได้' });
  }
});

// POST /api/attendance/bulk
router.post('/bulk', authRequired, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await ensureSubjectAttendanceSchema();
    const { date, subject_id, records } = req.body;
    if (!date || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ message: 'ข้อมูลการเช็คชื่อไม่ครบถ้วน' });
    }
    const targetSubjectId = Number(subject_id || 0);

    await conn.beginTransaction();
    for (const rec of records) {
      await conn.execute(
        `INSERT INTO attendances (student_id, subject_id, attendance_date, status, note, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           status = VALUES(status),
           note = VALUES(note),
           recorded_by = VALUES(recorded_by)`,
        [rec.student_id, targetSubjectId, date, rec.status || 'present', (rec.note || '').trim(), req.teacher.id]
      );
    }
    await conn.commit();

    res.json({
      message: 'บันทึกการเช็คชื่อเรียบร้อยแล้ว',
      count: records.length
    });
  } catch (err) {
    await conn.rollback();
    console.error('Save bulk attendance error:', err);
    res.status(500).json({ message: 'ไม่สามารถบันทึกการเช็คชื่อได้' });
  } finally {
    conn.release();
  }
});

// GET /api/attendance/stats?classroom_id=1&subject_id=0&month=2026-12
router.get('/stats', authRequired, async (req, res) => {
  try {
    await ensureSubjectAttendanceSchema();
    const { classroom_id, subject_id, month } = req.query;
    if (!classroom_id) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียน' });
    }

    let joinFilterSql = '';
    const params = [];
    if (subject_id !== undefined && subject_id !== '' && Number(subject_id) > 0) {
      joinFilterSql += ' AND a.subject_id = ?';
      params.push(Number(subject_id));
    }
    if (month) {
      joinFilterSql += ' AND DATE_FORMAT(a.attendance_date, "%Y-%m") = ?';
      params.push(month);
    }
    params.push(classroom_id);

    const [rows] = await pool.execute(`
      SELECT
        s.id AS student_id,
        s.student_code,
        s.student_number,
        s.prefix,
        s.first_name,
        s.last_name,
        COUNT(a.id) AS total_days,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_days,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_days,
        SUM(CASE WHEN a.status = 'sick' THEN 1 ELSE 0 END) AS sick_days,
        SUM(CASE WHEN a.status = 'personal' THEN 1 ELSE 0 END) AS personal_days,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_days
      FROM students s
      LEFT JOIN attendances a ON a.student_id = s.id ${joinFilterSql}
      WHERE s.classroom_id = ? AND s.is_active = 1
      GROUP BY s.id
      ORDER BY s.student_number ASC, s.id ASC
    `, params);

    const formatted = rows.map((r) => {
      const total = Number(r.total_days || 0);
      const attended = Number(r.present_days || 0) + Number(r.late_days || 0);
      const rate = total > 0 ? Math.round(((attended / total) * 100) * 10) / 10 : 100;
      return {
        ...r,
        total_days: total,
        present_days: Number(r.present_days || 0),
        late_days: Number(r.late_days || 0),
        sick_days: Number(r.sick_days || 0),
        personal_days: Number(r.personal_days || 0),
        absent_days: Number(r.absent_days || 0),
        attendance_rate: rate,
        is_risk: total > 0 && rate < 80
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error('Get attendance stats error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงสถิติเวลาเรียนได้' });
  }
});

module.exports = router;
