const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { ensureClassroomTeachersTable } = require('../utils/classroomTeachers');

const router = express.Router();

// GET /api/classrooms
router.get('/', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const isAdmin = req.teacher.role === 'admin';
    const includeSubjectRooms = req.query.include_subject_rooms === '1';

    let whereClause = '';
    const params = [];
    if (!isAdmin) {
      if (includeSubjectRooms) {
        whereClause = `WHERE (
          c.homeroom_teacher_id = ?
          OR EXISTS (SELECT 1 FROM classroom_teachers ct WHERE ct.classroom_id = c.id AND ct.teacher_id = ?)
          OR EXISTS (SELECT 1 FROM subjects sub WHERE sub.classroom_id = c.id AND sub.teacher_id = ?)
        )`;
        params.push(req.teacher.id, req.teacher.id, req.teacher.id);
      } else {
        whereClause = `WHERE (
          c.homeroom_teacher_id = ?
          OR EXISTS (SELECT 1 FROM classroom_teachers ct WHERE ct.classroom_id = c.id AND ct.teacher_id = ?)
        )`;
        params.push(req.teacher.id, req.teacher.id);
      }
    }

    const [rows] = await pool.execute(
      `
      SELECT
        c.*,
        COALESCE(
          (SELECT GROUP_CONCAT(t2.full_name ORDER BY t2.id SEPARATOR ', ')
           FROM classroom_teachers ct2
           JOIN teachers t2 ON t2.id = ct2.teacher_id
           WHERE ct2.classroom_id = c.id),
          t.full_name
        ) AS teacher_name,
        (SELECT GROUP_CONCAT(ct3.teacher_id ORDER BY ct3.teacher_id SEPARATOR ',')
         FROM classroom_teachers ct3
         WHERE ct3.classroom_id = c.id) AS homeroom_teacher_ids_raw,
        (SELECT COUNT(*) FROM students s WHERE s.classroom_id = c.id AND s.is_active = 1) AS student_count,
        (SELECT COUNT(*) FROM subjects sub WHERE sub.classroom_id = c.id) AS subject_count
      FROM classrooms c
      LEFT JOIN teachers t ON t.id = c.homeroom_teacher_id
      ${whereClause}
      ORDER BY c.academic_year DESC, c.grade_level ASC, c.room_number ASC
      `,
      params
    );
    const mapped = rows.map((r) => ({
      ...r,
      homeroom_teacher_ids: r.homeroom_teacher_ids_raw
        ? r.homeroom_teacher_ids_raw.split(',').map(Number).filter(Boolean)
        : (r.homeroom_teacher_id ? [Number(r.homeroom_teacher_id)] : [])
    }));
    res.json(mapped);
  } catch (err) {
    console.error('Get classrooms error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลห้องเรียนได้' });
  }
});

// POST /api/classrooms
router.post('/', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const { grade_level, room_number, academic_year, homeroom_teacher_id, homeroom_teacher_ids } = req.body;
    if (!grade_level || !room_number) {
      return res.status(400).json({ message: 'กรุณาระบุระดับชั้นและห้อง' });
    }
    const year = Number(academic_year || 2569);
    const teacherIds = Array.isArray(homeroom_teacher_ids)
      ? [...new Set(homeroom_teacher_ids.map(Number).filter(Boolean))]
      : (homeroom_teacher_id ? [Number(homeroom_teacher_id)] : [req.teacher.id]);
    const primaryTeacherId = teacherIds[0] || null;

    const [result] = await pool.execute(
      `INSERT INTO classrooms (grade_level, room_number, academic_year, homeroom_teacher_id)
       VALUES (?, ?, ?, ?)`,
      [grade_level.trim(), String(room_number).trim(), year, primaryTeacherId]
    );

    for (const tid of teacherIds) {
      await pool.execute(
        'INSERT IGNORE INTO classroom_teachers (classroom_id, teacher_id) VALUES (?, ?)',
        [result.insertId, tid]
      );
    }

    res.status(201).json({
      id: result.insertId,
      grade_level: grade_level.trim(),
      room_number: String(room_number).trim(),
      academic_year: year,
      homeroom_teacher_id: primaryTeacherId,
      homeroom_teacher_ids: teacherIds
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'มีห้องเรียนนี้ในปีการศึกษานี้อยู่แล้ว' });
    }
    console.error('Create classroom error:', err);
    res.status(500).json({ message: 'ไม่สามารถสร้างห้องเรียนได้' });
  }
});

// PUT /api/classrooms/:id (เปลี่ยนครูประจำชั้น / แก้ไขห้องเรียน)
router.put('/:id', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const classroomId = Number(req.params.id);
    const { grade_level, room_number, academic_year, homeroom_teacher_id, homeroom_teacher_ids } = req.body;
    const updates = [];
    const params = [];

    if (grade_level !== undefined) {
      if (!String(grade_level).trim()) {
        return res.status(400).json({ message: 'กรุณาระบุระดับชั้น' });
      }
      updates.push('grade_level = ?');
      params.push(String(grade_level).trim());
    }
    if (room_number !== undefined) {
      if (!String(room_number).trim()) {
        return res.status(400).json({ message: 'กรุณาระบุเลขห้อง' });
      }
      updates.push('room_number = ?');
      params.push(String(room_number).trim());
    }
    if (academic_year !== undefined) {
      updates.push('academic_year = ?');
      params.push(Number(academic_year || 2569));
    }

    let nextTeacherIds = null;
    if (Array.isArray(homeroom_teacher_ids)) {
      nextTeacherIds = [...new Set(homeroom_teacher_ids.map(Number).filter(Boolean))];
      updates.push('homeroom_teacher_id = ?');
      params.push(nextTeacherIds[0] || null);
    } else if (homeroom_teacher_id !== undefined) {
      const singleId = homeroom_teacher_id ? Number(homeroom_teacher_id) : null;
      nextTeacherIds = singleId ? [singleId] : [];
      updates.push('homeroom_teacher_id = ?');
      params.push(singleId);
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'ไม่มีข้อมูลสำหรับอัปเดต' });
    }

    params.push(classroomId);
    await pool.execute(
      `UPDATE classrooms SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    if (nextTeacherIds !== null) {
      await pool.execute('DELETE FROM classroom_teachers WHERE classroom_id = ?', [classroomId]);
      for (const tid of nextTeacherIds) {
        await pool.execute(
          'INSERT IGNORE INTO classroom_teachers (classroom_id, teacher_id) VALUES (?, ?)',
          [classroomId, tid]
        );
      }
    }
    res.json({ message: 'อัปเดตข้อมูลห้องเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'มีห้องเรียนนี้ในปีการศึกษานี้อยู่แล้ว' });
    }
    console.error('Update classroom error:', err);
    res.status(500).json({ message: 'ไม่สามารถอัปเดตข้อมูลห้องเรียนได้' });
  }
});

// DELETE /api/classrooms/:id
router.delete('/:id', authRequired, async (req, res) => {
  try {
    await pool.execute('DELETE FROM classrooms WHERE id = ?', [req.params.id]);
    res.json({ message: 'ลบห้องเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถลบห้องเรียนได้' });
  }
});

module.exports = router;
