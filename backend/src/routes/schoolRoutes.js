const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

let tableReady = false;

async function ensureSchoolTable() {
  if (tableReady) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS school_settings (
      id INT PRIMARY KEY DEFAULT 1,
      school_name VARCHAR(200) NOT NULL DEFAULT 'ผู้ช่วยครูประถมฯ',
      school_subtitle VARCHAR(200) NOT NULL DEFAULT 'ระบบบริหารห้องเรียน ปพ.5',
      director_name VARCHAR(200) NULL DEFAULT '',
      logo_data LONGTEXT NULL,
      login_illustration_data LONGTEXT NULL,
      login_bg_data LONGTEXT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const [cols] = await pool.execute(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'school_settings' AND COLUMN_NAME IN ('director_name', 'login_illustration_data', 'login_bg_data')`
  );
  const existingCols = new Set(cols.map((c) => c.COLUMN_NAME));
  if (!existingCols.has('director_name')) {
    await pool.execute("ALTER TABLE school_settings ADD COLUMN director_name VARCHAR(200) NULL DEFAULT '' AFTER school_subtitle");
  }
  if (!existingCols.has('login_illustration_data')) {
    await pool.execute('ALTER TABLE school_settings ADD COLUMN login_illustration_data LONGTEXT NULL AFTER logo_data');
  }
  if (!existingCols.has('login_bg_data')) {
    await pool.execute('ALTER TABLE school_settings ADD COLUMN login_bg_data LONGTEXT NULL AFTER login_illustration_data');
  }
  await pool.execute(`
    INSERT IGNORE INTO school_settings (id, school_name, school_subtitle, logo_data)
    VALUES (1, 'ผู้ช่วยครูประถมฯ', 'ระบบบริหารห้องเรียน ปพ.5', NULL)
  `);
  tableReady = true;
}

// GET /api/school (public so Login / Sidebar / ReportCard can display school branding)
router.get('/', async (req, res) => {
  try {
    await ensureSchoolTable();
    const [rows] = await pool.execute(
      'SELECT school_name, school_subtitle, director_name, logo_data, login_illustration_data, login_bg_data FROM school_settings WHERE id = 1'
    );
    const row = rows[0] || {
      school_name: 'ผู้ช่วยครูประถมฯ',
      school_subtitle: 'ระบบบริหารห้องเรียน ปพ.5',
      director_name: '',
      logo_data: null,
      login_illustration_data: null,
      login_bg_data: null
    };
    res.json(row);
  } catch (err) {
    console.error('Get school settings error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลโรงเรียนได้' });
  }
});

// PUT /api/school (update school name, subtitle, and uploaded logo)
router.put('/', authRequired, async (req, res) => {
  try {
    await ensureSchoolTable();
    const { school_name, school_subtitle, director_name, logo_data, login_illustration_data, login_bg_data } = req.body;
    const cleanName = String(school_name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ message: 'กรุณาระบุชื่อโรงเรียน' });
    }
    const cleanSubtitle = String(school_subtitle || '').trim() || 'ระบบบริหารห้องเรียน ปพ.5';
    const cleanDirector = String(director_name || '').trim();

    const parseImageData = (val, label) => {
      if (val === undefined || val === null || val === '') return null;
      const str = String(val);
      if (!str.startsWith('data:image/')) {
        throw new Error(`รูปแบบไฟล์${label}ไม่ถูกต้อง (รองรับเฉพาะไฟล์รูปภาพ)`);
      }
      return str;
    };

    let cleanLogo = null;
    let cleanIllustration = null;
    let cleanBg = null;
    try {
      cleanLogo = parseImageData(logo_data, 'โลโก้');
      cleanIllustration = parseImageData(login_illustration_data, 'ภาพประกอบหน้าเข้าสู่ระบบ');
      cleanBg = parseImageData(login_bg_data, 'ภาพพื้นหลังหน้าเข้าสู่ระบบ');
    } catch (validationErr) {
      return res.status(400).json({ message: validationErr.message });
    }

    await pool.execute(
      `UPDATE school_settings
       SET school_name = ?, school_subtitle = ?, director_name = ?, logo_data = ?, login_illustration_data = ?, login_bg_data = ?
       WHERE id = 1`,
      [cleanName, cleanSubtitle, cleanDirector, cleanLogo, cleanIllustration, cleanBg]
    );

    res.json({
      school_name: cleanName,
      school_subtitle: cleanSubtitle,
      director_name: cleanDirector,
      logo_data: cleanLogo,
      login_illustration_data: cleanIllustration,
      login_bg_data: cleanBg,
      message: 'บันทึกข้อมูลโรงเรียนเรียบร้อยแล้ว'
    });
  } catch (err) {
    console.error('Update school settings error:', err);
    res.status(500).json({ message: 'ไม่สามารถบันทึกข้อมูลโรงเรียนได้' });
  }
});

module.exports = router;
