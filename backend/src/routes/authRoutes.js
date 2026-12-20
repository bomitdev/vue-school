const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { authRequired, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register (คุณครูสมัครบัญชีด้วยตนเอง -> ต้องรอ Admin อนุมัติก่อนเข้าใช้งาน)
router.post('/register', async (req, res) => {
  try {
    const { username, password, full_name, position_title } = req.body;
    if (!username || !password || !full_name) {
      return res.status(400).json({ message: 'กรุณากรอกชื่อผู้ใช้ รหัสผ่าน และชื่อ-นามสกุลให้ครบถ้วน' });
    }
    const pw = String(password);
    if (
      pw.length < 8 ||
      !/[A-Z]/.test(pw) ||
      !/[a-z]/.test(pw) ||
      !/[0-9]/.test(pw) ||
      !/[^A-Za-z0-9\s]/.test(pw)
    ) {
      return res.status(400).json({
        message: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก ตัวเลข และอักขระพิเศษ อย่างน้อยอย่างละ 1 ตัว'
      });
    }

    const cleanUser = String(username).trim();
    const [existing] = await pool.execute('SELECT id FROM teachers WHERE username = ?', [cleanUser]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาตั้งชื่อผู้ใช้อื่น' });
    }

    // หากเป็นบัญชีแรกสุดในระบบที่ยังไม่มีใครเลย ให้เป็น admin และใช้งานได้ทันที
    const [[countRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM teachers');
    const isFirstEver = countRow.cnt === 0;

    const assignedRole = isFirstEver ? 'admin' : 'teacher';
    const isActive = isFirstEver ? 1 : 0;
    const approvalStatus = isFirstEver ? 'approved' : 'pending';

    const passwordHash = await bcrypt.hash(String(password), 10);
    const cleanName = String(full_name).trim();
    const cleanPos = (position_title || 'ครูผู้สอน').trim();

    const [result] = await pool.execute(
      `INSERT INTO teachers (username, password_hash, full_name, position_title, role, is_active, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [cleanUser, passwordHash, cleanName, cleanPos, assignedRole, isActive, approvalStatus]
    );

    if (isFirstEver) {
      const payload = {
        id: result.insertId,
        username: cleanUser,
        full_name: cleanName,
        position_title: cleanPos,
        role: assignedRole
      };
      const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
      return res.status(201).json({
        pending_approval: false,
        message: 'สร้างบัญชีผู้ดูแลระบบคนแรกเรียบร้อยแล้ว',
        token,
        teacher: payload
      });
    }

    res.status(201).json({
      pending_approval: true,
      username: cleanUser,
      message: 'ส่งคำขอสมัครสมาชิกสำเร็จ! กรุณารอผู้ดูแลระบบ (Admin) อนุมัติบัญชีก่อนเข้าใช้งาน'
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาดในการสมัครสมาชิก' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
    }

    const [rows] = await pool.execute(
      'SELECT id, username, password_hash, full_name, position_title, role, is_active, approval_status FROM teachers WHERE username = ?',
      [username.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    const teacher = rows[0];
    const isMatch = await bcrypt.compare(password, teacher.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
    }

    if (teacher.approval_status === 'pending') {
      return res.status(403).json({
        code: 'PENDING_APPROVAL',
        message: 'บัญชีของคุณอยู่ระหว่างรอผู้ดูแลระบบ (Admin) อนุมัติก่อนเข้าใช้งาน'
      });
    }

    if (Number(teacher.is_active) === 0 || teacher.approval_status === 'suspended') {
      return res.status(403).json({
        code: 'ACCOUNT_SUSPENDED',
        message: 'บัญชีนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ'
      });
    }

    const payload = {
      id: teacher.id,
      username: teacher.username,
      full_name: teacher.full_name,
      position_title: teacher.position_title,
      role: teacher.role
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      teacher: payload
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ' });
  }
});

// GET /api/auth/me
router.get('/me', authRequired, async (req, res) => {
  res.json({
    teacher: {
      id: req.teacher.id,
      username: req.teacher.username,
      full_name: req.teacher.full_name,
      position_title: req.teacher.position_title,
      role: req.teacher.role
    }
  });
});

// PUT /api/auth/profile
router.put('/profile', authRequired, async (req, res) => {
  try {
    const { full_name, position_title, new_password } = req.body;
    if (!full_name) {
      return res.status(400).json({ message: 'กรุณาระบุชื่อ-นามสกุล' });
    }

    if (new_password && String(new_password).trim().length > 0) {
      if (String(new_password).length < 4) {
        return res.status(400).json({ message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' });
      }
      const hash = await bcrypt.hash(String(new_password), 10);
      await pool.execute(
        'UPDATE teachers SET full_name = ?, position_title = ?, password_hash = ? WHERE id = ?',
        [full_name.trim(), (position_title || '').trim(), hash, req.teacher.id]
      );
    } else {
      await pool.execute(
        'UPDATE teachers SET full_name = ?, position_title = ? WHERE id = ?',
        [full_name.trim(), (position_title || '').trim(), req.teacher.id]
      );
    }

    const [[updated]] = await pool.execute(
      'SELECT id, username, full_name, position_title, role FROM teachers WHERE id = ?',
      [req.teacher.id]
    );
    res.json({ message: 'อัปเดตข้อมูลส่วนตัวเรียบร้อยแล้ว', teacher: updated });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ message: 'ไม่สามารถอัปเดตข้อมูลส่วนตัวได้' });
  }
});

module.exports = router;
