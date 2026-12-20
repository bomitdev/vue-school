const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

let photoColumnReady = false;
async function ensurePhotoColumn() {
  if (photoColumnReady) return;
  const [cols] = await pool.execute(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'students' AND COLUMN_NAME = 'photo_data'`
  );
  if (cols.length === 0) {
    await pool.execute('ALTER TABLE students ADD COLUMN photo_data LONGTEXT NULL AFTER guardian_phone');
  }
  photoColumnReady = true;
}

function normalizePhotoData(val) {
  if (val === undefined || val === null || val === '') return null;
  const str = String(val);
  if (!str.startsWith('data:image/')) {
    throw new Error('รูปแบบไฟล์รูปภาพไม่ถูกต้อง');
  }
  return str;
}

// GET /api/students?classroom_id=1
router.get('/', authRequired, async (req, res) => {
  try {
    await ensurePhotoColumn();
    const { classroom_id } = req.query;
    let sql = `
      SELECT s.*, c.grade_level, c.room_number, c.academic_year
      FROM students s
      JOIN classrooms c ON c.id = s.classroom_id
      WHERE s.is_active = 1
    `;
    const params = [];
    if (classroom_id) {
      sql += ' AND s.classroom_id = ?';
      params.push(classroom_id);
    }
    sql += ' ORDER BY s.classroom_id ASC, s.student_number ASC, s.id ASC';

    const [rows] = await pool.execute(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Get students error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงรายชื่อนักเรียนได้' });
  }
});

// POST /api/students
router.post('/', authRequired, async (req, res) => {
  try {
    await ensurePhotoColumn();
    const {
      student_code,
      student_number,
      prefix,
      first_name,
      last_name,
      classroom_id,
      guardian_phone,
      photo_data
    } = req.body;

    if (!student_code || !first_name || !last_name || !classroom_id) {
      return res.status(400).json({ message: 'กรุณากรอกรหัสนักเรียน ชื่อ-นามสกุล และห้องเรียนให้ครบถ้วน' });
    }

    let cleanPhoto = null;
    try {
      cleanPhoto = normalizePhotoData(photo_data);
    } catch (err) {
      return res.status(400).json({ message: err.message });
    }

    const [result] = await pool.execute(
      `INSERT INTO students (student_code, student_number, prefix, first_name, last_name, classroom_id, guardian_phone, photo_data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(student_code).trim(),
        Number(student_number || 1),
        prefix || 'ด.ช.',
        first_name.trim(),
        last_name.trim(),
        Number(classroom_id),
        (guardian_phone || '').trim(),
        cleanPhoto
      ]
    );

    res.status(201).json({ id: result.insertId, message: 'เพิ่มนักเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'รหัสประจำตัวนักเรียนนี้ซ้ำกับในระบบ' });
    }
    console.error('Create student error:', err);
    res.status(500).json({ message: 'ไม่สามารถเพิ่มนักเรียนได้' });
  }
});

// POST /api/students/import (นำเข้ารายชื่อนักเรียนจำนวนมากจาก Excel/CSV)
router.post('/import', authRequired, async (req, res) => {
  try {
    const { classroom_id, students } = req.body;
    const classroomId = Number(classroom_id);
    if (!classroomId || !Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียนและระบุรายชื่อนักเรียนอย่างน้อย 1 คน' });
    }

    let insertedCount = 0;
    const skipped = [];

    for (let i = 0; i < students.length; i += 1) {
      const row = students[i] || {};
      const studentCode = String(row.student_code || '').trim();
      const firstName = String(row.first_name || '').trim();
      const lastName = String(row.last_name || '').trim();
      const prefix = String(row.prefix || 'ด.ช.').trim() || 'ด.ช.';
      const studentNumber = Number(row.student_number || i + 1);
      const guardianPhone = String(row.guardian_phone || '').trim();

      if (!studentCode || !firstName || !lastName) {
        skipped.push({ row: i + 1, student_code: studentCode || '-', reason: 'ข้อมูลไม่ครบ (ต้องมีรหัส ชื่อ และนามสกุล)' });
        continue;
      }

      try {
        await pool.execute(
          `INSERT INTO students (student_code, student_number, prefix, first_name, last_name, classroom_id, guardian_phone)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [studentCode, studentNumber, prefix, firstName, lastName, classroomId, guardianPhone]
        );
        insertedCount += 1;
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          skipped.push({ row: i + 1, student_code: studentCode, reason: 'รหัสนักเรียนซ้ำในระบบ' });
        } else {
          skipped.push({ row: i + 1, student_code: studentCode, reason: 'บันทึกไม่สำเร็จ' });
        }
      }
    }

    res.status(201).json({
      insertedCount,
      skippedCount: skipped.length,
      skipped,
      message: `นำเข้าสำเร็จ ${insertedCount} คน${skipped.length > 0 ? ` (ข้าม ${skipped.length} รายการ)` : ''}`
    });
  } catch (err) {
    console.error('Import students error:', err);
    res.status(500).json({ message: 'ไม่สามารถนำเข้ารายชื่อนักเรียนได้' });
  }
});

// PUT /api/students/:id
router.put('/:id', authRequired, async (req, res) => {
  try {
    await ensurePhotoColumn();
    const {
      student_code,
      student_number,
      prefix,
      first_name,
      last_name,
      classroom_id,
      guardian_phone,
      photo_data
    } = req.body;

    let cleanPhoto = null;
    try {
      cleanPhoto = normalizePhotoData(photo_data);
    } catch (err) {
      return res.status(400).json({ message: err.message });
    }

    await pool.execute(
      `UPDATE students
       SET student_code = ?, student_number = ?, prefix = ?, first_name = ?, last_name = ?, classroom_id = ?, guardian_phone = ?, photo_data = ?
       WHERE id = ?`,
      [
        String(student_code).trim(),
        Number(student_number || 1),
        prefix || 'ด.ช.',
        first_name.trim(),
        last_name.trim(),
        Number(classroom_id),
        (guardian_phone || '').trim(),
        cleanPhoto,
        req.params.id
      ]
    );

    res.json({ message: 'แก้ไขข้อมูลนักเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'รหัสประจำตัวนักเรียนนี้ซ้ำกับคนอื่นในระบบ' });
    }
    res.status(500).json({ message: 'ไม่สามารถแก้ไขข้อมูลนักเรียนได้' });
  }
});

// DELETE /api/students/:id
router.delete('/:id', authRequired, async (req, res) => {
  try {
    await pool.execute('DELETE FROM students WHERE id = ?', [req.params.id]);
    res.json({ message: 'ลบรายชื่อนักเรียนเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถลบข้อมูลนักเรียนได้' });
  }
});

module.exports = router;
