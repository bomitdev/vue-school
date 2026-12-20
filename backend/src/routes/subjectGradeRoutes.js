const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { calculateThaiGrade } = require('../utils/gradeCalculator');
const { ensureClassroomTeachersTable } = require('../utils/classroomTeachers');

const router = express.Router();

// GET /api/subjects?classroom_id=1
router.get('/', authRequired, async (req, res) => {
  try {
    await ensureClassroomTeachersTable();
    const { classroom_id } = req.query;
    const isAdmin = req.teacher.role === 'admin';
    let sql = `
      SELECT
        sub.*,
        c.grade_level,
        c.room_number,
        c.academic_year,
        t.full_name AS teacher_name,
        COALESCE((SELECT SUM(si.max_score) FROM score_items si WHERE si.subject_id = sub.id), 0) AS total_max_score,
        (SELECT COUNT(*) FROM score_items si WHERE si.subject_id = sub.id) AS item_count
      FROM subjects sub
      JOIN classrooms c ON c.id = sub.classroom_id
      LEFT JOIN teachers t ON t.id = sub.teacher_id
    `;
    const conditions = [];
    const params = [];
    if (classroom_id) {
      conditions.push('sub.classroom_id = ?');
      params.push(classroom_id);
    }
    if (!isAdmin) {
      conditions.push(`(
        c.homeroom_teacher_id = ?
        OR EXISTS (SELECT 1 FROM classroom_teachers ct WHERE ct.classroom_id = c.id AND ct.teacher_id = ?)
        OR sub.teacher_id = ?
      )`);
      params.push(req.teacher.id, req.teacher.id, req.teacher.id);
    }
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY sub.classroom_id ASC, sub.subject_code ASC';

    const [rows] = await pool.execute(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Get subjects error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงรายการวิชาได้' });
  }
});

// POST /api/subjects
router.post('/', authRequired, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { subject_code, subject_name, credit, classroom_id, term, teacher_id, create_default_items } = req.body;
    if (!subject_code || !subject_name || !classroom_id) {
      return res.status(400).json({ message: 'กรุณาระบุรหัสวิชา ชื่อวิชา และห้องเรียน' });
    }

    await conn.beginTransaction();
    const [result] = await conn.execute(
      `INSERT INTO subjects (subject_code, subject_name, credit, classroom_id, teacher_id, term)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        subject_code.trim(),
        subject_name.trim(),
        Number(credit || 1.0),
        Number(classroom_id),
        Number(teacher_id || req.teacher.id),
        Number(term ?? 0)
      ]
    );
    const subjectId = result.insertId;

    if (create_default_items !== false) {
      const defaults = [
        ['คะแนนเก็บหน่วยที่ 1', 'collect', 25, 1],
        ['คะแนนเก็บหน่วยที่ 2', 'collect', 25, 2],
        ['ชิ้นงาน / การบ้าน', 'collect', 20, 3],
        ['สอบปลายภาค/ปลายปี', 'exam', 30, 4]
      ];
      for (const item of defaults) {
        await conn.execute(
          `INSERT INTO score_items (subject_id, title, category, max_score, sort_order)
           VALUES (?, ?, ?, ?, ?)`,
          [subjectId, item[0], item[1], item[2], item[3]]
        );
      }
    }

    await conn.commit();
    res.status(201).json({ id: subjectId, message: 'สร้างรายวิชาเรียบร้อยแล้ว' });
  } catch (err) {
    await conn.rollback();
    console.error('Create subject error:', err);
    res.status(500).json({ message: 'ไม่สามารถสร้างรายวิชาได้' });
  } finally {
    conn.release();
  }
});

// PUT /api/subjects/:id (อัปเดตครูประจำวิชาหรือข้อมูลรายวิชา)
router.put('/:id', authRequired, async (req, res) => {
  try {
    const subjectId = Number(req.params.id);
    const { teacher_id, subject_code, subject_name, credit, term } = req.body;

    const [existing] = await pool.execute('SELECT * FROM subjects WHERE id = ?', [subjectId]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'ไม่พบรายวิชานี้' });
    }
    const cur = existing[0];

    const nextTeacherId = teacher_id === null || teacher_id === '' ? null : Number(teacher_id ?? cur.teacher_id);
    const nextCode = subject_code !== undefined ? String(subject_code).trim() : cur.subject_code;
    const nextName = subject_name !== undefined ? String(subject_name).trim() : cur.subject_name;
    const nextCredit = credit !== undefined ? Number(credit) : cur.credit;
    const nextTerm = term !== undefined ? Number(term) : cur.term;

    await pool.execute(
      `UPDATE subjects
       SET teacher_id = ?, subject_code = ?, subject_name = ?, credit = ?, term = ?
       WHERE id = ?`,
      [nextTeacherId, nextCode, nextName, nextCredit, nextTerm, subjectId]
    );

    let teacherName = null;
    if (nextTeacherId) {
      const [tRows] = await pool.execute('SELECT full_name FROM teachers WHERE id = ?', [nextTeacherId]);
      teacherName = tRows[0]?.full_name || null;
    }

    res.json({
      id: subjectId,
      teacher_id: nextTeacherId,
      teacher_name: teacherName,
      message: 'อัปเดตครูประจำวิชาเรียบร้อยแล้ว'
    });
  } catch (err) {
    console.error('Update subject error:', err);
    res.status(500).json({ message: 'ไม่สามารถอัปเดตข้อมูลรายวิชาได้' });
  }
});

// DELETE /api/subjects/:id
router.delete('/:id', authRequired, async (req, res) => {
  try {
    await pool.execute('DELETE FROM subjects WHERE id = ?', [req.params.id]);
    res.json({ message: 'ลบรายวิชาเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถลบรายวิชาได้' });
  }
});

// GET /api/subjects/:id/gradebook
router.get('/:id/gradebook', authRequired, async (req, res) => {
  try {
    const subjectId = req.params.id;
    const [subRows] = await pool.execute(
      `SELECT sub.*, c.grade_level, c.room_number, c.academic_year, t.full_name AS teacher_name
       FROM subjects sub
       JOIN classrooms c ON c.id = sub.classroom_id
       LEFT JOIN teachers t ON t.id = sub.teacher_id
       WHERE sub.id = ?`,
      [subjectId]
    );
    if (subRows.length === 0) {
      return res.status(404).json({ message: 'ไม่พบรายวิชานี้' });
    }
    const subject = subRows[0];

    const [items] = await pool.execute(
      'SELECT * FROM score_items WHERE subject_id = ? ORDER BY sort_order ASC, id ASC',
      [subjectId]
    );

    const [students] = await pool.execute(
      `SELECT id, student_code, student_number, prefix, first_name, last_name
       FROM students
       WHERE classroom_id = ? AND is_active = 1
       ORDER BY student_number ASC, id ASC`,
      [subject.classroom_id]
    );

    const [scores] = await pool.execute(
      `SELECT ss.score_item_id, ss.student_id, ss.score, ss.updated_at, t.full_name AS recorded_by_name
       FROM student_scores ss
       JOIN score_items si ON si.id = ss.score_item_id
       LEFT JOIN teachers t ON t.id = ss.recorded_by
       WHERE si.subject_id = ?
       ORDER BY ss.updated_at DESC`,
      [subjectId]
    );

    const latestRecorder = scores.find((s) => s.recorded_by_name) || null;

    const scoreMap = {};
    for (const sc of scores) {
      if (!scoreMap[sc.student_id]) scoreMap[sc.student_id] = {};
      scoreMap[sc.student_id][sc.score_item_id] = sc.score !== null ? Number(sc.score) : null;
    }

    const totalMaxScore = items.reduce((sum, item) => sum + Number(item.max_score), 0);

    const studentRows = students.map((stu) => {
      const stuScores = {};
      let totalScore = 0;
      for (const item of items) {
        const val = scoreMap[stu.id]?.[item.id] ?? null;
        stuScores[item.id] = val;
        if (val !== null && !Number.isNaN(Number(val))) {
          totalScore += Number(val);
        }
      }
      totalScore = Math.round(totalScore * 100) / 100;
      const { percentage, grade } = calculateThaiGrade(totalScore, totalMaxScore);

      return {
        ...stu,
        scores: stuScores,
        total_score: totalScore,
        percentage,
        grade
      };
    });

    res.json({
      subject,
      last_recorded_by: latestRecorder?.recorded_by_name || null,
      last_updated_at: latestRecorder?.updated_at || null,
      items: items.map((i) => ({ ...i, max_score: Number(i.max_score) })),
      total_max_score: totalMaxScore,
      students: studentRows
    });
  } catch (err) {
    console.error('Get gradebook error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลตารางคะแนนได้' });
  }
});

// POST /api/subjects/:id/items
router.post('/:id/items', authRequired, async (req, res) => {
  try {
    const subjectId = req.params.id;
    const { title, category, max_score } = req.body;
    if (!title || !max_score || Number(max_score) <= 0) {
      return res.status(400).json({ message: 'กรุณาระบุชื่อช่องคะแนนและคะแนนเต็มที่มากกว่า 0' });
    }

    const [[orderRow]] = await pool.execute(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM score_items WHERE subject_id = ?',
      [subjectId]
    );

    const [result] = await pool.execute(
      `INSERT INTO score_items (subject_id, title, category, max_score, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [subjectId, title.trim(), category || 'collect', Number(max_score), orderRow.next_order]
    );

    res.status(201).json({ id: result.insertId, message: 'เพิ่มช่องคะแนนเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Add score item error:', err);
    res.status(500).json({ message: 'ไม่สามารถเพิ่มช่องคะแนนได้' });
  }
});

// PUT /api/subjects/items/:itemId
router.put('/items/:itemId', authRequired, async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const { title, category, max_score } = req.body;
    if (!title || !String(title).trim() || !max_score || Number(max_score) <= 0) {
      return res.status(400).json({ message: 'กรุณาระบุชื่อช่องคะแนนและคะแนนเต็มที่มากกว่า 0' });
    }
    await pool.execute(
      `UPDATE score_items
       SET title = ?, category = ?, max_score = ?
       WHERE id = ?`,
      [String(title).trim(), category === 'exam' ? 'exam' : 'collect', Number(max_score), itemId]
    );
    res.json({ message: 'อัปเดตช่องคะแนนเรียบร้อยแล้ว' });
  } catch (err) {
    console.error('Update score item error:', err);
    res.status(500).json({ message: 'ไม่สามารถอัปเดตช่องคะแนนได้' });
  }
});

// DELETE /api/subjects/items/:itemId
router.delete('/items/:itemId', authRequired, async (req, res) => {
  try {
    await pool.execute('DELETE FROM score_items WHERE id = ?', [req.params.itemId]);
    res.json({ message: 'ลบช่องคะแนนเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ message: 'ไม่สามารถลบช่องคะแนนได้' });
  }
});

// POST /api/subjects/:id/scores/bulk
router.post('/:id/scores/bulk', authRequired, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const subjectId = req.params.id;
    const { entries } = req.body;
    if (!Array.isArray(entries)) {
      return res.status(400).json({ message: 'รูปแบบข้อมูลคะแนนไม่ถูกต้อง' });
    }

    const [items] = await conn.execute(
      'SELECT id, max_score FROM score_items WHERE subject_id = ?',
      [subjectId]
    );
    const maxMap = {};
    for (const item of items) {
      maxMap[item.id] = Number(item.max_score);
    }

    await conn.beginTransaction();
    for (const entry of entries) {
      const maxVal = maxMap[entry.score_item_id];
      if (maxVal === undefined) continue;

      let val = entry.score;
      if (val === '' || val === null || val === undefined) {
        val = null;
      } else {
        val = Number(val);
        if (Number.isNaN(val) || val < 0) val = 0;
        if (val > maxVal) val = maxVal;
      }

      await conn.execute(
        `INSERT INTO student_scores (score_item_id, student_id, score, recorded_by)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           score = VALUES(score),
           recorded_by = VALUES(recorded_by)`,
        [entry.score_item_id, entry.student_id, val, req.teacher.id]
      );
    }
    await conn.commit();

    res.json({ message: 'บันทึกคะแนนและคำนวณเกรดเรียบร้อยแล้ว' });
  } catch (err) {
    await conn.rollback();
    console.error('Bulk save scores error:', err);
    res.status(500).json({ message: 'ไม่สามารถบันทึกคะแนนได้' });
  } finally {
    conn.release();
  }
});

module.exports = router;
