const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { ensureClassroomTeachersTable } = require('../utils/classroomTeachers');

const router = express.Router();

function requireAdmin(req, res, next) {
  if (req.teacher.role !== 'admin') {
    return res.status(403).json({ message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่จัดการหรืออนุมัติบัญชีครูได้' });
  }
  next();
}

// GET /api/teachers (เรียงคนรออนุมัติขึ้นบนสุดให้ Admin เห็นชัดเจน)
router.get('/', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const [rows] = await pool.query(`
      SELECT
        t.id,
        t.username,
        t.full_name,
        t.position_title,
        t.role,
        t.is_active,
        t.approval_status,
        t.created_at,
        (SELECT GROUP_CONCAT(DISTINCT CONCAT(c.grade_level, '/', c.room_number) ORDER BY c.grade_level, c.room_number SEPARATOR ', ')
         FROM classrooms c
         LEFT JOIN classroom_teachers ct ON ct.classroom_id = c.id
         WHERE c.homeroom_teacher_id = t.id OR ct.teacher_id = t.id) AS homeroom_list,
        (SELECT COUNT(*) FROM subjects sub WHERE sub.teacher_id = t.id) AS subject_count
      FROM teachers t
      ORDER BY
        CASE WHEN t.approval_status = 'pending' THEN 0 ELSE 1 END ASC,
        t.role ASC,
        t.id ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Get teachers error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงรายชื่อคุณครูได้' });
  }
});

// POST /api/teachers/:id/approve (Admin กดอนุมัติในคลิกเดียว)
router.post('/:id/approve', authRequired, requireAdmin, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    await pool.execute(
      `UPDATE teachers SET is_active = 1, approval_status = 'approved' WHERE id = ?`,
      [targetId]
    );
    res.json({ message: 'อนุมัติบัญชีคุณครูให้เข้าใช้งานระบบได้เรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Approve teacher error:', err);
    res.status(500).json({ message: 'ไม่สามารถอนุมัติบัญชีคุณครูได้' });
  }
});

// POST /api/teachers (Admin เพิ่มบัญชีคุณครูใหม่ -> อนุมัติให้ทันที)
router.post('/', authRequired, requireAdmin, async (req, res) => {
  try {
    const { username, password, full_name, position_title, role } = req.body;
    if (!username || !password || !full_name) {
      return res.status(400).json({ message: 'กรุณากรอกชื่อผู้ใช้ รหัสผ่าน และชื่อ-นามสกุลให้ครบ' });
    }
    if (String(password).length < 4) {
      return res.status(400).json({ message: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.execute(
      `INSERT INTO teachers (username, password_hash, full_name, position_title, role, is_active, approval_status)
       VALUES (?, ?, ?, ?, ?, 1, 'approved')`,
      [
        String(username).trim(),
        passwordHash,
        String(full_name).trim(),
        (position_title || 'ครูผู้สอน').trim(),
        role === 'admin' ? 'admin' : 'teacher'
      ]
    );

    res.status(201).json({ id: result.insertId, message: 'เพิ่มและอนุมัติบัญชีคุณครูเรียบร้อยแล้ว' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว' });
    }
    console.error('Create teacher error:', err);
    res.status(500).json({ message: 'ไม่สามารถเพิ่มบัญชีคุณครูได้' });
  }
});

// PUT /api/teachers/:id (Admin แก้ไขข้อมูล / สิทธิ์ / รีเซ็ตรหัสผ่าน / เปลี่ยนสถานะ)
router.put('/:id', authRequired, requireAdmin, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const { full_name, position_title, role, approval_status, is_active, new_password } = req.body;

    // คำนวณสถานะให้สอดคล้องกัน
    let nextStatus = approval_status;
    if (!nextStatus) {
      nextStatus = Number(is_active ?? 1) === 1 ? 'approved' : 'suspended';
    }
    const nextActive = nextStatus === 'approved' ? 1 : 0;

    if (targetId === req.teacher.id) {
      if (nextActive === 0) {
        return res.status(400).json({ message: 'ไม่สามารถระงับบัญชีของตนเองได้' });
      }
      if (role && role !== 'admin') {
        return res.status(400).json({ message: 'ไม่สามารถลดสิทธิ์ Admin ของตนเองได้' });
      }
    }

    if (new_password && String(new_password).trim().length > 0) {
      const hash = await bcrypt.hash(String(new_password), 10);
      await pool.execute(
        `UPDATE teachers
         SET full_name = ?, position_title = ?, role = ?, is_active = ?, approval_status = ?, password_hash = ?
         WHERE id = ?`,
        [
          String(full_name).trim(),
          (position_title || '').trim(),
          role === 'admin' ? 'admin' : 'teacher',
          nextActive,
          nextStatus,
          hash,
          targetId
        ]
      );
    } else {
      await pool.execute(
        `UPDATE teachers
         SET full_name = ?, position_title = ?, role = ?, is_active = ?, approval_status = ?
         WHERE id = ?`,
        [
          String(full_name).trim(),
          (position_title || '').trim(),
          role === 'admin' ? 'admin' : 'teacher',
          nextActive,
          nextStatus,
          targetId
        ]
      );
    }

    res.json({ message: 'บันทึกการแก้ไขบัญชีคุณครูเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Update teacher error:', err);
    res.status(500).json({ message: 'ไม่สามารถแก้ไขบัญชีคุณครูได้' });
  }
});

// DELETE /api/teachers/:id (ลบหรือปฏิเสธคำขอสมัคร)
router.delete('/:id', authRequired, requireAdmin, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.teacher.id) {
      return res.status(400).json({ message: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' });
    }
    await pool.execute('DELETE FROM teachers WHERE id = ?', [targetId]);
    res.json({ message: 'ลบบัญชีคุณครูเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถลบบัญชีคุณครูได้' });
  }
});

module.exports = router;
