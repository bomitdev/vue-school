const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'vue-school-elementary-secret-2026';

async function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const [rows] = await pool.execute(
      'SELECT id, username, full_name, position_title, role, is_active, approval_status FROM teachers WHERE id = ?',
      [decoded.id]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: 'ไม่พบบัญชีผู้ใช้งาน' });
    }
    const teacher = rows[0];
    if (teacher.approval_status === 'pending') {
      return res.status(403).json({ message: 'บัญชีของคุณยังอยู่ระหว่างรอผู้ดูแลระบบ (Admin) อนุมัติ' });
    }
    if (Number(teacher.is_active) === 0 || teacher.approval_status === 'suspended') {
      return res.status(401).json({ message: 'บัญชีนี้ถูกระงับการใช้งาน' });
    }
    req.teacher = teacher;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  }
}

module.exports = { authRequired, JWT_SECRET };
