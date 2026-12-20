const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { calculateDesirableOverall } = require('../utils/gradeCalculator');

const router = express.Router();

// GET /api/evaluations?classroom_id=1
router.get('/', authRequired, async (req, res) => {
  try {
    const { classroom_id } = req.query;
    if (!classroom_id) {
      return res.status(400).json({ message: 'กรุณาเลือกห้องเรียน' });
    }

    const [[classroom]] = await pool.execute(
      'SELECT * FROM classrooms WHERE id = ?',
      [classroom_id]
    );
    if (!classroom) {
      return res.status(404).json({ message: 'ไม่พบห้องเรียน' });
    }

    const [rows] = await pool.execute(`
      SELECT
        s.id AS student_id,
        s.student_code,
        s.student_number,
        s.prefix,
        s.first_name,
        s.last_name,
        COALESCE(e.reading_thinking_writing, 3) AS reading_thinking_writing,
        COALESCE(e.c1_nation, 3) AS c1_nation,
        COALESCE(e.c2_honesty, 3) AS c2_honesty,
        COALESCE(e.c3_discipline, 3) AS c3_discipline,
        COALESCE(e.c4_learning, 3) AS c4_learning,
        COALESCE(e.c5_sufficiency, 3) AS c5_sufficiency,
        COALESCE(e.c6_commitment, 3) AS c6_commitment,
        COALESCE(e.c7_thai_identity, 3) AS c7_thai_identity,
        COALESCE(e.c8_public_mind, 3) AS c8_public_mind,
        COALESCE(e.desirable_overall, 3) AS desirable_overall,
        COALESCE(e.activity_result, 'ผ') AS activity_result,
        COALESCE(e.teacher_comment, '') AS teacher_comment,
        t.full_name AS recorded_by_name,
        e.updated_at,
        CASE WHEN e.id IS NOT NULL THEN 1 ELSE 0 END AS is_saved
      FROM students s
      LEFT JOIN development_evals e
        ON e.student_id = s.id AND e.academic_year = ?
      LEFT JOIN teachers t ON t.id = e.recorded_by
      WHERE s.classroom_id = ? AND s.is_active = 1
      ORDER BY s.student_number ASC, s.id ASC
    `, [classroom.academic_year, classroom_id]);

    const latestSample = rows.find((r) => r.recorded_by_name) || null;

    res.json({
      classroom,
      last_recorded_by: latestSample?.recorded_by_name || null,
      last_updated_at: latestSample?.updated_at || null,
      students: rows
    });
  } catch (err) {
    console.error('Get evaluations error:', err);
    res.status(500).json({ message: 'ไม่สามารถโหลดข้อมูลการประเมินได้' });
  }
});

// POST /api/evaluations/bulk
router.post('/bulk', authRequired, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { academic_year, records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ message: 'ไม่มีข้อมูลสำหรับบันทึก' });
    }
    const year = Number(academic_year || 2569);

    await conn.beginTransaction();
    for (const r of records) {
      const traits = [
        r.c1_nation, r.c2_honesty, r.c3_discipline, r.c4_learning,
        r.c5_sufficiency, r.c6_commitment, r.c7_thai_identity, r.c8_public_mind
      ];
      const overall = calculateDesirableOverall(traits);

      await conn.execute(
        `INSERT INTO development_evals (
          student_id, academic_year, reading_thinking_writing,
          c1_nation, c2_honesty, c3_discipline, c4_learning,
          c5_sufficiency, c6_commitment, c7_thai_identity, c8_public_mind,
          desirable_overall, activity_result, teacher_comment, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          reading_thinking_writing = VALUES(reading_thinking_writing),
          c1_nation = VALUES(c1_nation),
          c2_honesty = VALUES(c2_honesty),
          c3_discipline = VALUES(c3_discipline),
          c4_learning = VALUES(c4_learning),
          c5_sufficiency = VALUES(c5_sufficiency),
          c6_commitment = VALUES(c6_commitment),
          c7_thai_identity = VALUES(c7_thai_identity),
          c8_public_mind = VALUES(c8_public_mind),
          desirable_overall = VALUES(desirable_overall),
          activity_result = VALUES(activity_result),
          teacher_comment = VALUES(teacher_comment),
          recorded_by = VALUES(recorded_by)`,
        [
          r.student_id,
          year,
          Number(r.reading_thinking_writing ?? 3),
          Number(r.c1_nation ?? 3),
          Number(r.c2_honesty ?? 3),
          Number(r.c3_discipline ?? 3),
          Number(r.c4_learning ?? 3),
          Number(r.c5_sufficiency ?? 3),
          Number(r.c6_commitment ?? 3),
          Number(r.c7_thai_identity ?? 3),
          Number(r.c8_public_mind ?? 3),
          overall,
          r.activity_result || 'ผ',
          (r.teacher_comment || '').trim(),
          req.teacher.id
        ]
      );
    }
    await conn.commit();

    res.json({ message: 'บันทึกผลการประเมินคุณลักษณะและพัฒนาการเรียบร้อยแล้ว' });
  } catch (err) {
    await conn.rollback();
    console.error('Save evaluations error:', err);
    res.status(500).json({ message: 'ไม่สามารถบันทึกผลการประเมินได้' });
  } finally {
    conn.release();
  }
});

module.exports = router;
