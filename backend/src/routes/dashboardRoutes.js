const os = require('os');
const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { ensureClassroomTeachersTable } = require('../utils/classroomTeachers');

const router = express.Router();

function getLanFrontendUrls(frontendPort = 5179) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        // ข้าม Virtual Switch (เช่น Hyper-V / WSL 172.x) ให้แสดง IP วง LAN หลักก่อน
        const isVirtual = name.toLowerCase().includes('vethernet') || name.toLowerCase().includes('wsl');
        urls.push({
          interface: name,
          ip: net.address,
          url: `http://${net.address}:${frontendPort}`,
          isPrimary: !isVirtual
        });
      }
    }
  }
  urls.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return urls;
}

// GET /api/dashboard/summary
router.get('/summary', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const today = req.query.date || new Date().toISOString().slice(0, 10);
    const isAdmin = req.teacher.role === 'admin';
    const teacherId = req.teacher.id;
    const homeroomCond = '(c.homeroom_teacher_id = ? OR EXISTS (SELECT 1 FROM classroom_teachers ct WHERE ct.classroom_id = c.id AND ct.teacher_id = ?))';

    const [[counts]] = isAdmin
      ? await pool.query(`
          SELECT
            (SELECT COUNT(*) FROM classrooms) AS total_classrooms,
            (SELECT COUNT(*) FROM students WHERE is_active = 1) AS total_students,
            (SELECT COUNT(*) FROM subjects) AS total_subjects,
            (SELECT COUNT(*) FROM teachers WHERE is_active = 1 AND approval_status = 'approved') AS total_teachers,
            (SELECT COUNT(*) FROM teachers WHERE approval_status = 'pending') AS pending_teachers
        `)
      : await pool.execute(
          `
          SELECT
            (SELECT COUNT(*) FROM classrooms c WHERE ${homeroomCond}) AS total_classrooms,
            (SELECT COUNT(*) FROM students s JOIN classrooms c ON c.id = s.classroom_id WHERE s.is_active = 1 AND ${homeroomCond}) AS total_students,
            (SELECT COUNT(*) FROM subjects sub JOIN classrooms c ON c.id = sub.classroom_id WHERE (${homeroomCond} OR sub.teacher_id = ?)) AS total_subjects,
            (SELECT COUNT(*) FROM teachers WHERE is_active = 1 AND approval_status = 'approved') AS total_teachers,
            0 AS pending_teachers
          `,
          [teacherId, teacherId, teacherId, teacherId, teacherId, teacherId, teacherId]
        );

    const classroomWhere = isAdmin ? '' : `WHERE ${homeroomCond}`;
    const classroomParams = isAdmin ? [today] : [today, teacherId, teacherId];

    const [classroomToday] = await pool.execute(
      `
      SELECT
        c.id AS classroom_id,
        c.grade_level,
        c.room_number,
        c.academic_year,
        COALESCE(
          (SELECT GROUP_CONCAT(t2.full_name ORDER BY t2.id SEPARATOR ', ')
           FROM classroom_teachers ct2
           JOIN teachers t2 ON t2.id = ct2.teacher_id
           WHERE ct2.classroom_id = c.id),
          ht.full_name
        ) AS homeroom_teacher_name,
        COUNT(s.id) AS total_students,
        SUM(CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END) AS recorded_count,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) AS present_count,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_count,
        SUM(CASE WHEN a.status IN ('sick', 'personal') THEN 1 ELSE 0 END) AS leave_count,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
        MAX(rt.full_name) AS recorded_by_name
      FROM classrooms c
      LEFT JOIN teachers ht ON ht.id = c.homeroom_teacher_id
      LEFT JOIN students s ON s.classroom_id = c.id AND s.is_active = 1
      LEFT JOIN attendances a ON a.student_id = s.id AND a.attendance_date = ?
      LEFT JOIN teachers rt ON rt.id = a.recorded_by
      ${classroomWhere}
      GROUP BY c.id
      ORDER BY c.grade_level, c.room_number
      `,
      classroomParams
    );

    const alertWhere = isAdmin ? '' : `AND ${homeroomCond}`;
    const alertParams = isAdmin ? [today] : [today, teacherId, teacherId];

    const [todayAlerts] = await pool.execute(
      `
      SELECT
        s.id AS student_id,
        s.student_number,
        s.prefix,
        s.first_name,
        s.last_name,
        c.grade_level,
        c.room_number,
        a.status,
        a.note,
        t.full_name AS recorded_by_name
      FROM attendances a
      JOIN students s ON s.id = a.student_id
      JOIN classrooms c ON c.id = s.classroom_id
      LEFT JOIN teachers t ON t.id = a.recorded_by
      WHERE a.attendance_date = ? AND a.status != 'present'
      ${alertWhere}
      ORDER BY c.grade_level, c.room_number, s.student_number
      `,
      alertParams
    );

    const lowWhere = isAdmin ? '' : `AND ${homeroomCond}`;
    const lowParams = isAdmin ? [] : [teacherId, teacherId];

    const [lowAttendance] = await pool.execute(
      `
      SELECT
        s.id AS student_id,
        s.student_code,
        s.student_number,
        s.prefix,
        s.first_name,
        s.last_name,
        c.grade_level,
        c.room_number,
        COUNT(a.id) AS total_days,
        SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_days,
        ROUND((SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) / COUNT(a.id)) * 100, 1) AS attendance_rate
      FROM students s
      JOIN classrooms c ON c.id = s.classroom_id
      JOIN attendances a ON a.student_id = s.id
      WHERE s.is_active = 1
      ${lowWhere}
      GROUP BY s.id
      HAVING COUNT(a.id) >= 3 AND attendance_rate < 80
      ORDER BY attendance_rate ASC
      `,
      lowParams
    );

    res.json({
      today,
      counts,
      networkUrls: getLanFrontendUrls(5179),
      classroomToday,
      todayAlerts,
      lowAttendance
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลภาพรวมได้' });
  }
});

module.exports = router;
