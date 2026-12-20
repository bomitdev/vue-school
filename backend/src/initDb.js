const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function initDb() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
    multipleStatements: true
  });

  try {
    await connection.query('SET NAMES utf8mb4');
    console.log('1. Running schema.sql...');
    const schemaSql = fs.readFileSync(
      path.join(__dirname, '..', 'sql', 'schema.sql'),
      'utf8'
    );
    await connection.query(schemaSql);

    console.log('2. Seeding sample teacher, classrooms, students, subjects, and scores...');
    const passwordHash = await bcrypt.hash('123456', 10);

    // Teacher
    const [teacherRes] = await connection.execute(
      `INSERT INTO teachers (username, password_hash, full_name, position_title, role)
       VALUES (?, ?, ?, ?, ?)`,
      ['teacher', passwordHash, 'ครูพิมพ์ใจ รักเด็กดี', 'ครูประจำชั้น ป.4/1', 'teacher']
    );
    const teacherId = teacherRes.insertId;

    // Classrooms
    const [room1Res] = await connection.execute(
      `INSERT INTO classrooms (grade_level, room_number, academic_year, homeroom_teacher_id)
       VALUES (?, ?, ?, ?)`,
      ['ป.4', '1', 2569, teacherId]
    );
    const room1Id = room1Res.insertId;

    const [room2Res] = await connection.execute(
      `INSERT INTO classrooms (grade_level, room_number, academic_year, homeroom_teacher_id)
       VALUES (?, ?, ?, ?)`,
      ['ป.4', '2', 2569, teacherId]
    );
    const room2Id = room2Res.insertId;

    // Students for ป.4/1
    const sampleStudentsR1 = [
      ['69401', 1, 'ด.ช.', 'กิตติพงศ์', 'ใจกล้า', '081-234-5601'],
      ['69402', 2, 'ด.ช.', 'ณัฐวุฒิ', 'สุขสวัสดิ์', '081-234-5602'],
      ['69403', 3, 'ด.ช.', 'ธนภัทร', 'เจริญผล', '081-234-5603'],
      ['69404', 4, 'ด.ช.', 'ภูวดล', 'ศรีสุวรรณ', '081-234-5604'],
      ['69405', 5, 'ด.ญ.', 'กัญญาณัฐ', 'อ่อนหวาน', '081-234-5605'],
      ['69406', 6, 'ด.ญ.', 'ชลธิชา', 'มีสุข', '081-234-5606'],
      ['69407', 7, 'ด.ญ.', 'ปภาวรินท์', 'ตั้งใจเรียน', '081-234-5607'],
      ['69408', 8, 'ด.ญ.', 'แพรวา', 'รุ่งเรือง', '081-234-5608'],
      ['69409', 9, 'ด.ช.', 'สิรภพ', 'เพียรดี', '081-234-5609'],
      ['69410', 10, 'ด.ญ.', 'อัญชิสา', 'สว่างจิต', '081-234-5610']
    ];

    const studentIdsR1 = [];
    for (const s of sampleStudentsR1) {
      const [res] = await connection.execute(
        `INSERT INTO students (student_code, student_number, prefix, first_name, last_name, classroom_id, guardian_phone)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [s[0], s[1], s[2], s[3], s[4], room1Id, s[5]]
      );
      studentIdsR1.push(res.insertId);
    }

    // Students for ป.4/2
    const sampleStudentsR2 = [
      ['69421', 1, 'ด.ช.', 'ภาคิน', 'สายชล', '089-111-2201'],
      ['69422', 2, 'ด.ญ.', 'ลลิตา', 'งามตา', '089-111-2202'],
      ['69423', 3, 'ด.ช.', 'วรเมธ', 'บุญช่วย', '089-111-2203'],
      ['69424', 4, 'ด.ญ.', 'พิมพ์ชนก', 'สดใส', '089-111-2204']
    ];
    for (const s of sampleStudentsR2) {
      await connection.execute(
        `INSERT INTO students (student_code, student_number, prefix, first_name, last_name, classroom_id, guardian_phone)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [s[0], s[1], s[2], s[3], s[4], room2Id, s[5]]
      );
    }

    // Seed recent 5 days of attendance for ป.4/1
    const today = new Date();
    for (let d = 4; d >= 0; d--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - d);
      const dateStr = dt.toISOString().slice(0, 10);

      for (let i = 0; i < studentIdsR1.length; i++) {
        let status = 'present';
        let note = '';
        if (d === 0 && i === 2) {
          status = 'sick';
          note = 'ผู้ปกครองโทรแจ้งมีไข้';
        } else if (d === 0 && i === 8) {
          status = 'late';
          note = 'รถติดฝนตก';
        } else if (d === 2 && i === 3) {
          status = 'personal';
          note = 'ไปทำธุระกับครอบครัว';
        } else if (d === 3 && i === 3) {
          status = 'absent';
          note = '';
        }
        await connection.execute(
          `INSERT INTO attendances (student_id, attendance_date, status, note)
           VALUES (?, ?, ?, ?)`,
          [studentIdsR1[i], dateStr, status, note]
        );
      }
    }

    // Subjects for ป.4/1
    const [thaiSubRes] = await connection.execute(
      `INSERT INTO subjects (subject_code, subject_name, credit, classroom_id, teacher_id, term)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['ท14101', 'ภาษาไทย ป.4', 4.0, room1Id, teacherId, 0]
    );
    const thaiSubjectId = thaiSubRes.insertId;

    const [mathSubRes] = await connection.execute(
      `INSERT INTO subjects (subject_code, subject_name, credit, classroom_id, teacher_id, term)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['ค14101', 'คณิตศาสตร์ ป.4', 4.0, room1Id, teacherId, 0]
    );
    const mathSubjectId = mathSubRes.insertId;

    // Score Items for ภาษาไทย ป.4 (รวม 100 คะแนน)
    const thaiItems = [
      ['หน่วยที่ 1 การอ่านออกเสียง', 'collect', 20, 1],
      ['หน่วยที่ 2 การเขียนสื่อสาร', 'collect', 20, 2],
      ['สมุดงาน / การบ้าน', 'collect', 30, 3],
      ['สอบปลายปี', 'exam', 30, 4]
    ];
    const thaiItemIds = [];
    for (const item of thaiItems) {
      const [res] = await connection.execute(
        `INSERT INTO score_items (subject_id, title, category, max_score, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [thaiSubjectId, item[0], item[1], item[2], item[3]]
      );
      thaiItemIds.push(res.insertId);
    }

    // Score Items for คณิตศาสตร์ ป.4 (รวม 100 คะแนน)
    const mathItems = [
      ['บทที่ 1 จำนวนนับและบวกลบ', 'collect', 25, 1],
      ['บทที่ 2 การคูณและการหาร', 'collect', 25, 2],
      ['แบบฝึกหัดรายสัปดาห์', 'collect', 20, 3],
      ['สอบปลายปี', 'exam', 30, 4]
    ];
    for (const item of mathItems) {
      await connection.execute(
        `INSERT INTO score_items (subject_id, title, category, max_score, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [mathSubjectId, item[0], item[1], item[2], item[3]]
      );
    }

    // Sample Scores for ภาษาไทย ป.4
    const sampleScores = [
      [18, 17, 28, 25], // 88 -> 4
      [15, 14, 24, 21], // 74 -> 3
      [16, 16, 26, 20], // 78 -> 3.5
      [11, 10, 18, 15], // 54 -> 1
      [19, 18, 29, 27], // 93 -> 4
      [14, 15, 22, 18], // 69 -> 2.5
      [20, 19, 30, 28], // 97 -> 4
      [13, 12, 20, 17], // 62 -> 2
      [12, 11, 19, 14], // 56 -> 1.5
      [17, 16, 25, 23]  // 81 -> 4
    ];

    for (let i = 0; i < studentIdsR1.length; i++) {
      for (let j = 0; j < thaiItemIds.length; j++) {
        await connection.execute(
          `INSERT INTO student_scores (score_item_id, student_id, score)
           VALUES (?, ?, ?)`,
          [thaiItemIds[j], studentIdsR1[i], sampleScores[i][j]]
        );
      }

      // Seed development evaluations
      const rtw = i === 3 ? 2 : 3;
      const overall = i === 3 ? 2 : 3;
      const comment = i === 6
        ? 'มีความรับผิดชอบดีเยี่ยม ช่วยเหลือเพื่อนในห้องเสมอ'
        : i === 3
          ? 'ควรฝึกทบทวนการอ่านสะกดคำเพิ่มเติมที่บ้าน'
          : 'ตั้งใจเรียนและมีวินัยดี';
      await connection.execute(
        `INSERT INTO development_evals (
          student_id, academic_year, reading_thinking_writing,
          c1_nation, c2_honesty, c3_discipline, c4_learning,
          c5_sufficiency, c6_commitment, c7_thai_identity, c8_public_mind,
          desirable_overall, activity_result, teacher_comment
        ) VALUES (?, 2569, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ผ', ?)`,
        [
          studentIdsR1[i], rtw,
          overall, overall, overall, overall,
          overall, overall, overall, overall,
          overall, comment
        ]
      );
    }

    console.log('Database vue_school_db initialized and seeded successfully!');
  } finally {
    await connection.end();
  }
}

initDb().catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
