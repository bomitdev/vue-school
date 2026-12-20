const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

let tableReady = false;
async function ensureScheduleTable() {
  if (tableReady) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS class_schedules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      classroom_id INT NOT NULL,
      subject_id INT NOT NULL,
      day_of_week TINYINT NOT NULL COMMENT '1=จันทร์..5=ศุกร์, 6=เสาร์, 7=อาทิตย์',
      period_no TINYINT NOT NULL DEFAULT 1,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      room_label VARCHAR(50) NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_sched_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
      CONSTRAINT fk_sched_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  tableReady = true;
}

// GET /api/schedules/my (ตารางสอนส่วนตัวของครูที่ล็อกอินอยู่ ทุกห้องที่สอน)
router.get('/my', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    const [rows] = await pool.execute(
      `
      SELECT
        cs.*,
        sub.subject_code,
        sub.subject_name,
        sub.teacher_id,
        t.full_name AS teacher_name,
        c.grade_level,
        c.room_number
      FROM class_schedules cs
      JOIN subjects sub ON sub.id = cs.subject_id
      JOIN classrooms c ON c.id = cs.classroom_id
      LEFT JOIN teachers t ON t.id = sub.teacher_id
      WHERE sub.teacher_id = ?
      ORDER BY cs.day_of_week ASC, cs.start_time ASC, cs.period_no ASC
      `,
      [req.teacher.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Get my schedules error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดตารางสอนของฉันได้' });
  }
});

// GET /api/schedules?classroom_id=1
router.get('/', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    const { classroom_id } = req.query;
    if (!classroom_id) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียน' });
    }
    const [rows] = await pool.execute(
      `
      SELECT
        cs.*,
        sub.subject_code,
        sub.subject_name,
        sub.teacher_id,
        t.full_name AS teacher_name
      FROM class_schedules cs
      JOIN subjects sub ON sub.id = cs.subject_id
      LEFT JOIN teachers t ON t.id = sub.teacher_id
      WHERE cs.classroom_id = ?
      ORDER BY cs.day_of_week ASC, cs.start_time ASC, cs.period_no ASC
      `,
      [classroom_id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Get schedules error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดตารางเรียนได้' });
  }
});

// GET /api/schedules/current?classroom_id=1&day=1&time=09:00:00
router.get('/current', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    const { classroom_id, day, time } = req.query;
    if (!classroom_id) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียน' });
    }
    const now = new Date();
    const jsDay = now.getDay(); // 0=Sun..6=Sat
    const defaultDay = jsDay === 0 ? 7 : jsDay;
    const targetDay = Number(day || defaultDay);
    const pad = (n) => String(n).padStart(2, '0');
    const defaultTime = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const targetTime = time || defaultTime;

    const [todaySlots] = await pool.execute(
      `
      SELECT
        cs.*,
        sub.subject_code,
        sub.subject_name,
        sub.teacher_id,
        t.full_name AS teacher_name
      FROM class_schedules cs
      JOIN subjects sub ON sub.id = cs.subject_id
      LEFT JOIN teachers t ON t.id = sub.teacher_id
      WHERE cs.classroom_id = ? AND cs.day_of_week = ?
      ORDER BY cs.start_time ASC, cs.period_no ASC
      `,
      [classroom_id, targetDay]
    );

    const currentSlot = todaySlots.find((s) => s.start_time <= targetTime && targetTime <= s.end_time) || null;
    const nextSlot = todaySlots.find((s) => s.start_time > targetTime) || null;

    res.json({
      day_of_week: targetDay,
      time: targetTime,
      currentSlot,
      nextSlot,
      todaySlots
    });
  } catch (err) {
    console.error('Get current schedule error:', err);
    res.status(500).json({ message: 'ไม่สามารถตรวจสอบตารางเรียนปัจจุบันได้' });
  }
});

// POST /api/schedules
router.post('/', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    const { classroom_id, subject_id, day_of_week, period_no, start_time, end_time, room_label } = req.body;
    if (!classroom_id || !subject_id || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({ message: 'กรุณาระบุห้องเรียน วิชา วัน และเวลาให้ครบถ้วน' });
    }
    if (String(end_time) <= String(start_time)) {
      return res.status(400).json({ message: 'เวลาเลิกเรียนต้องมากกว่าเวลาเริ่มเรียน' });
    }

    const [result] = await pool.execute(
      `INSERT INTO class_schedules (classroom_id, subject_id, day_of_week, period_no, start_time, end_time, room_label)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(classroom_id),
        Number(subject_id),
        Number(day_of_week),
        Number(period_no || 1),
        String(start_time).slice(0, 8),
        String(end_time).slice(0, 8),
        String(room_label || '').trim()
      ]
    );

    res.status(201).json({ id: result.insertId, message: 'เพิ่มคาบเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Create schedule error:', err);
    res.status(500).json({ message: 'ไม่สามารถเพิ่มคาบเรียนได้' });
  }
});

// PUT /api/schedules/:id
router.put('/:id', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    const { subject_id, day_of_week, period_no, start_time, end_time, room_label } = req.body;
    if (!subject_id || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({ message: 'กรุณาระบุข้อมูลคาบเรียนให้ครบถ้วน' });
    }
    if (String(end_time) <= String(start_time)) {
      return res.status(400).json({ message: 'เวลาเลิกเรียนต้องมากกว่าเวลาเริ่มเรียน' });
    }

    await pool.execute(
      `UPDATE class_schedules
       SET subject_id = ?, day_of_week = ?, period_no = ?, start_time = ?, end_time = ?, room_label = ?
       WHERE id = ?`,
      [
        Number(subject_id),
        Number(day_of_week),
        Number(period_no || 1),
        String(start_time).slice(0, 8),
        String(end_time).slice(0, 8),
        String(room_label || '').trim(),
        req.params.id
      ]
    );

    res.json({ message: 'อัปเดตคาบเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Update schedule error:', err);
    res.status(500).json({ message: 'ไม่สามารถแก้ไขคาบเรียนได้' });
  }
});

// DELETE /api/schedules/:id
router.delete('/:id', authRequired, async (req, res) => {
  try {
    await ensureScheduleTable();
    await pool.execute('DELETE FROM class_schedules WHERE id = ?', [req.params.id]);
    res.json({ message: 'ลบคาบเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Delete schedule error:', err);
    res.status(500).json({ message: 'ไม่สามารถลบคาบเรียนได้' });
  }
});

module.exports = router;
