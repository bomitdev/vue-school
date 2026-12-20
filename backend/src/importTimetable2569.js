const bcrypt = require('bcryptjs');
const pool = require('./config/db');

const PERIODS = {
  1: ['08:30:00', '09:30:00'],
  2: ['09:31:00', '10:30:00'],
  3: ['10:31:00', '11:30:00'],
  5: ['12:30:00', '13:30:00'],
  6: ['13:31:00', '14:30:00'],
  7: ['14:31:00', '15:30:00']
};

const TEACHERS_TO_ENSURE = [
  { username: 'noppamas', full_name: 'นางนพมาศ สมคิด', position_title: 'ครูผู้สอน (คณิตศาสตร์)' },
  { username: 'chanyut', full_name: 'นายชาญยุทธ ลือนาม', position_title: 'ครูผู้สอน (การงานอาชีพ)' },
  { username: 'rungarun', full_name: 'นางสาวรุ่งอรุณ โจระสา', position_title: 'ครูผู้สอน (ภาษาไทย-อังกฤษ)' },
  { username: 'nuengruthai', full_name: 'นางสาวหนึ่งฤทัย โมระดา', position_title: 'ครูผู้สอน (วิทยาศาสตร์-ประวัติ)' },
  { username: 'pijitra', full_name: 'นางสาวพิจิตรา ประสานศรี', position_title: 'ครูผู้สอน (ภาษาไทย-สังคม)' },
  { username: 'waratip', full_name: 'นายวราทิพย์ ชราศรี', position_title: 'ครูผู้สอน (สุขศึกษา-ศิลปะ)' },
  { username: 'maneerin', full_name: 'คุณครูมณีรินทร์ บุญลุมา', position_title: 'ครูประจำชั้น ป.4/2' }
];

// [teacherUsername, day(1-5), period, roomLabel, subjectCode, subjectName]
const SLOTS = [
  // 1. นางนพมาศ สมคิด
  ['noppamas', 1, 1, 'ป.5/1', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 1, 3, 'ป.4/1', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['noppamas', 1, 5, 'ป.6/2', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 1, 6, 'ป.5/2', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 2, 1, 'ป.5/2', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 2, 2, 'ป.5/1', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 2, 3, 'ป.6/1', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 2, 5, 'ป.4/1', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['noppamas', 3, 2, 'ป.5/2', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 3, 3, 'ป.6/1', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 3, 5, 'ป.6/2', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 3, 6, 'ป.4/1', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['noppamas', 4, 1, 'ป.5/1', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 4, 2, 'ป.5/2', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 4, 3, 'ป.6/2', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 4, 5, 'ป.6/1', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 5, 1, 'ป.5/1', 'ค15101', 'คณิตศาสตร์ ป.5'],
  ['noppamas', 5, 2, 'ป.4/1', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['noppamas', 5, 3, 'ป.6/1', 'ค16101', 'คณิตศาสตร์ ป.6'],
  ['noppamas', 5, 5, 'ป.6/2', 'ค16101', 'คณิตศาสตร์ ป.6'],

  // 2. นายชาญยุทธ ลือนาม
  ['chanyut', 1, 1, 'ป.6/2', 'ง16101', 'การงานอาชีพ ป.6'],
  ['chanyut', 1, 2, 'ป.5/2', 'ก15901', 'แนะแนว ป.5'],
  ['chanyut', 1, 5, 'ป.6/1', 'ส16201', 'ต้านทุจริต ป.6'],
  ['chanyut', 1, 6, 'ป.5/1', 'ง15101', 'การงานอาชีพ ป.5'],
  ['chanyut', 2, 2, 'ป.4/2', 'ท14101', 'ภาษาไทย ป.4'],
  ['chanyut', 2, 3, 'ป.5/2', 'ง15101', 'การงานอาชีพ ป.5'],
  ['chanyut', 2, 6, 'ป.5/1', 'ง15101', 'การงานอาชีพ ป.5'],
  ['chanyut', 3, 1, 'ป.4/1', 'ส14201', 'ต้านทุจริต ป.4'],
  ['chanyut', 3, 2, 'ป.6/2', 'ง16101', 'การงานอาชีพ ป.6'],
  ['chanyut', 3, 3, 'ป.4/1', 'ง14101', 'การงานอาชีพ ป.4'],
  ['chanyut', 3, 5, 'ป.6/1', 'ง16101', 'การงานอาชีพ ป.6'],
  ['chanyut', 3, 6, 'ป.6/2', 'ส16201', 'ต้านทุจริต ป.6'],
  ['chanyut', 4, 1, 'ป.5/2', 'ง15101', 'การงานอาชีพ ป.5'],
  ['chanyut', 4, 2, 'ป.4/1', 'ก14901', 'แนะแนว ป.4'],
  ['chanyut', 4, 3, 'ป.5/2', 'ส15201', 'ต้านทุจริต ป.5'],
  ['chanyut', 4, 5, 'ป.5/1', 'ส15201', 'ต้านทุจริต ป.5'],
  ['chanyut', 5, 1, 'ป.4/2', 'ส14101', 'สังคมศึกษา ป.4'],
  ['chanyut', 5, 2, 'ป.6/1', 'ง16101', 'การงานอาชีพ ป.6'],
  ['chanyut', 5, 3, 'ป.4/1', 'ง14101', 'การงานอาชีพ ป.4'],
  ['chanyut', 5, 5, 'ป.5/1', 'ก15901', 'แนะแนว ป.5'],

  // 3. นางสาวรุ่งอรุณ โจระสา
  ['rungarun', 1, 1, 'ป.5/2', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 1, 2, 'ป.5/1', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 1, 3, 'ป.6/1', 'อ16101', 'ภาษาอังกฤษ ป.6'],
  ['rungarun', 1, 5, 'ป.5/1', 'อ15101', 'ภาษาอังกฤษ ป.5'],
  ['rungarun', 1, 6, 'ป.4/1', 'อ14101', 'ภาษาอังกฤษ ป.4'],
  ['rungarun', 2, 1, 'ป.6/2', 'อ16101', 'ภาษาอังกฤษ ป.6'],
  ['rungarun', 2, 2, 'ป.5/2', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 2, 3, 'ป.5/1', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 2, 5, 'ป.5/2', 'อ15101', 'ภาษาอังกฤษ ป.5'],
  ['rungarun', 2, 6, 'ป.6/1', 'ก16901', 'แนะแนว ป.6'],
  ['rungarun', 3, 1, 'ป.5/2', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 3, 2, 'ป.5/1', 'อ15101', 'ภาษาอังกฤษ ป.5'],
  ['rungarun', 3, 3, 'ป.5/1', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 4, 1, 'ป.6/2', 'อ16101', 'ภาษาอังกฤษ ป.6'],
  ['rungarun', 4, 3, 'ป.6/1', 'อ16101', 'ภาษาอังกฤษ ป.6'],
  ['rungarun', 4, 5, 'ป.6/2', 'ก16901', 'แนะแนว ป.6'],
  ['rungarun', 5, 1, 'ป.5/2', 'อ15101', 'ภาษาอังกฤษ ป.5'],
  ['rungarun', 5, 2, 'ป.5/1', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 5, 3, 'ป.5/2', 'ท15101', 'ภาษาไทย ป.5'],
  ['rungarun', 5, 5, 'ป.4/1', 'อ14101', 'ภาษาอังกฤษ ป.4'],

  // 4. นางสาวหนึ่งฤทัย โมระดา
  ['nuengruthai', 1, 1, 'ป.6/1', 'ว16101', 'วิทยาศาสตร์และเทคโนโลยี ป.6'],
  ['nuengruthai', 1, 2, 'ป.4/1', 'ท14101', 'ภาษาไทย ป.4'],
  ['nuengruthai', 1, 3, 'ป.6/2', 'ว16101', 'วิทยาศาสตร์และเทคโนโลยี ป.6'],
  ['nuengruthai', 1, 5, 'ป.4/1', 'ว14101', 'วิทยาศาสตร์และเทคโนโลยี ป.4'],
  ['nuengruthai', 2, 1, 'ป.4/1', 'ว14101', 'วิทยาศาสตร์และเทคโนโลยี ป.4'],
  ['nuengruthai', 2, 2, 'ป.4/1', 'ท14101', 'ภาษาไทย ป.4'],
  ['nuengruthai', 2, 5, 'ป.5/1', 'ว15101', 'วิทยาศาสตร์และเทคโนโลยี ป.5'],
  ['nuengruthai', 2, 6, 'ป.5/2', 'ว15101', 'วิทยาศาสตร์และเทคโนโลยี ป.5'],
  ['nuengruthai', 3, 1, 'ป.6/2', 'ว16101', 'วิทยาศาสตร์และเทคโนโลยี ป.6'],
  ['nuengruthai', 3, 2, 'ป.4/1', 'ท14101', 'ภาษาไทย ป.4'],
  ['nuengruthai', 3, 5, 'ป.4/1', 'ส14102', 'ประวัติศาสตร์ ป.4'],
  ['nuengruthai', 3, 6, 'ป.5/1', 'ส15102', 'ประวัติศาสตร์ ป.5'],
  ['nuengruthai', 4, 1, 'ป.6/1', 'ว16101', 'วิทยาศาสตร์และเทคโนโลยี ป.6'],
  ['nuengruthai', 4, 2, 'ป.6/1', 'ส16102', 'ประวัติศาสตร์ ป.6'],
  ['nuengruthai', 4, 3, 'ป.4/1', 'ท14101', 'ภาษาไทย ป.4'],
  ['nuengruthai', 5, 1, 'ป.6/2', 'ส16102', 'ประวัติศาสตร์ ป.6'],
  ['nuengruthai', 5, 2, 'ป.5/2', 'ว15101', 'วิทยาศาสตร์และเทคโนโลยี ป.5'],
  ['nuengruthai', 5, 3, 'ป.5/1', 'ว15101', 'วิทยาศาสตร์และเทคโนโลยี ป.5'],
  ['nuengruthai', 5, 5, 'ป.5/2', 'ส15102', 'ประวัติศาสตร์ ป.5'],

  // 5. นางสาวพิจิตรา ประสานศรี
  ['pijitra', 1, 1, 'ป.4/2', 'ท14101', 'ภาษาไทย ป.4'],
  ['pijitra', 1, 2, 'ป.6/1', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 1, 3, 'ป.5/1', 'ส15101', 'สังคมศึกษา ป.5'],
  ['pijitra', 1, 6, 'ป.6/2', 'ส16101', 'สังคมศึกษา ป.6'],
  ['pijitra', 2, 1, 'ป.5/1', 'ส15101', 'สังคมศึกษา ป.5'],
  ['pijitra', 2, 2, 'ป.6/2', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 2, 3, 'ป.4/1', 'ส14101', 'สังคมศึกษา ป.4'],
  ['pijitra', 2, 5, 'ป.6/1', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 2, 6, 'ป.6/2', 'ส16101', 'สังคมศึกษา ป.6'],
  ['pijitra', 3, 1, 'ป.6/1', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 3, 3, 'ป.6/2', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 3, 5, 'ป.5/2', 'ส15101', 'สังคมศึกษา ป.5'],
  ['pijitra', 3, 6, 'ป.6/1', 'ส16101', 'สังคมศึกษา ป.6'],
  ['pijitra', 4, 1, 'ป.4/1', 'ส14101', 'สังคมศึกษา ป.4'],
  ['pijitra', 4, 2, 'ป.6/2', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 4, 5, 'ป.5/2', 'ส15101', 'สังคมศึกษา ป.5'],
  ['pijitra', 5, 1, 'ป.6/1', 'ส16101', 'สังคมศึกษา ป.6'],
  ['pijitra', 5, 3, 'ป.6/2', 'ท16101', 'ภาษาไทย ป.6'],
  ['pijitra', 5, 5, 'ป.6/1', 'ท16101', 'ภาษาไทย ป.6'],

  // 6. นายวราทิพย์ ชราศรี
  ['waratip', 1, 1, 'ป.4/1', 'พ14101', 'สุขศึกษาและพลศึกษา ป.4'],
  ['waratip', 1, 2, 'ป.6/2', 'พ16101', 'สุขศึกษาและพลศึกษา ป.6'],
  ['waratip', 1, 3, 'ป.5/2', 'ศ15101', 'ศิลปะ ป.5'],
  ['waratip', 1, 5, 'ป.5/2', 'พ15101', 'สุขศึกษาและพลศึกษา ป.5'],
  ['waratip', 1, 6, 'ป.6/1', 'ศ16101', 'ศิลปะ ป.6'],
  ['waratip', 2, 1, 'ป.6/1', 'ศ16101', 'ศิลปะ ป.6'],
  ['waratip', 2, 2, 'ป.6/1', 'พ16101', 'สุขศึกษาและพลศึกษา ป.6'],
  ['waratip', 2, 3, 'ป.6/2', 'พ16101', 'สุขศึกษาและพลศึกษา ป.6'],
  ['waratip', 2, 5, 'ป.6/2', 'ศ16101', 'ศิลปะ ป.6'],
  ['waratip', 2, 6, 'ป.4/1', 'พ14101', 'สุขศึกษาและพลศึกษา ป.4'],
  ['waratip', 3, 1, 'ป.5/1', 'ศ15101', 'ศิลปะ ป.5'],
  ['waratip', 3, 2, 'ป.6/1', 'พ16101', 'สุขศึกษาและพลศึกษา ป.6'],
  ['waratip', 3, 3, 'ป.5/2', 'พ15101', 'สุขศึกษาและพลศึกษา ป.5'],
  ['waratip', 3, 5, 'ป.5/1', 'พ15101', 'สุขศึกษาและพลศึกษา ป.5'],
  ['waratip', 3, 6, 'ป.5/2', 'ศ15101', 'ศิลปะ ป.5'],
  ['waratip', 4, 2, 'ป.5/1', 'ศ15101', 'ศิลปะ ป.5'],
  ['waratip', 4, 3, 'ป.5/1', 'พ15101', 'สุขศึกษาและพลศึกษา ป.5'],
  ['waratip', 4, 5, 'ป.4/1', 'ศ14101', 'ศิลปะ ป.4'],
  ['waratip', 5, 1, 'ป.4/1', 'ศ14101', 'ศิลปะ ป.4'],
  ['waratip', 5, 2, 'ป.6/2', 'ศ16101', 'ศิลปะ ป.6'],

  // 7. คุณครูมณีรินทร์ บุญลุมา (ป.4/2)
  ['maneerin', 1, 2, 'ป.4/2', 'ส14101', 'สังคมศึกษา ป.4'],
  ['maneerin', 1, 3, 'ป.4/2', 'ส14102', 'ประวัติศาสตร์ ป.4'],
  ['maneerin', 1, 5, 'ป.4/2', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['maneerin', 1, 6, 'ป.4/2', 'ง14101', 'การงานอาชีพ ป.4'],
  ['maneerin', 2, 1, 'ป.4/2', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['maneerin', 2, 3, 'ป.4/2', 'ศ14101', 'ศิลปะ ป.4'],
  ['maneerin', 2, 5, 'ป.4/2', 'อ14101', 'ภาษาอังกฤษ ป.4'],
  ['maneerin', 2, 6, 'ป.4/2', 'พ14101', 'สุขศึกษาและพลศึกษา ป.4'],
  ['maneerin', 3, 1, 'ป.4/2', 'ง14101', 'การงานอาชีพ ป.4'],
  ['maneerin', 3, 2, 'ป.4/2', 'ก14901', 'แนะแนว ป.4'],
  ['maneerin', 3, 3, 'ป.4/2', 'อ14101', 'ภาษาอังกฤษ ป.4'],
  ['maneerin', 3, 5, 'ป.4/2', 'ท14101', 'ภาษาไทย ป.4'],
  ['maneerin', 3, 6, 'ป.4/2', 'พ14101', 'สุขศึกษาและพลศึกษา ป.4'],
  ['maneerin', 4, 1, 'ป.4/2', 'ว14101', 'วิทยาศาสตร์และเทคโนโลยี ป.4'],
  ['maneerin', 4, 2, 'ป.4/2', 'ท14101', 'ภาษาไทย ป.4'],
  ['maneerin', 4, 3, 'ป.4/2', 'ศ14101', 'ศิลปะ ป.4'],
  ['maneerin', 4, 5, 'ป.4/2', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['maneerin', 5, 2, 'ป.4/2', 'ส14201', 'ต้านทุจริต ป.4'],
  ['maneerin', 5, 3, 'ป.4/2', 'ค14101', 'คณิตศาสตร์ ป.4'],
  ['maneerin', 5, 5, 'ป.4/2', 'ว14101', 'วิทยาศาสตร์และเทคโนโลยี ป.4']
];

async function run() {
  const defaultHash = await bcrypt.hash('Teacher@123', 10);

  // 1. Ensure class_schedules table exists
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS class_schedules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      classroom_id INT NOT NULL,
      subject_id INT NOT NULL,
      day_of_week TINYINT NOT NULL,
      period_no TINYINT NOT NULL DEFAULT 1,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      room_label VARCHAR(50) NULL DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_sched_classroom FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
      CONSTRAINT fk_sched_subject FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // 2. Ensure teachers exist
  const teacherIdByUser = {};
  let createdTeachers = 0;
  for (const t of TEACHERS_TO_ENSURE) {
    const [existing] = await pool.execute('SELECT id FROM teachers WHERE username = ?', [t.username]);
    if (existing.length > 0) {
      teacherIdByUser[t.username] = existing[0].id;
    } else {
      const [res] = await pool.execute(
        `INSERT INTO teachers (username, password_hash, full_name, position_title, role, is_active, approval_status)
         VALUES (?, ?, ?, ?, 'teacher', 1, 'approved')`,
        [t.username, defaultHash, t.full_name, t.position_title]
      );
      teacherIdByUser[t.username] = res.insertId;
      createdTeachers += 1;
    }
  }

  // 3. Map classrooms
  const [classRows] = await pool.query('SELECT id, grade_level, room_number FROM classrooms');
  const classroomByLabel = {};
  for (const c of classRows) {
    classroomByLabel[`${c.grade_level}/${c.room_number}`] = c.id;
  }

  // 4. Ensure subjects & insert schedule slots (idempotent per classroom + day + period + subject)
  let createdSubjects = 0;
  let createdSlots = 0;
  for (const [teacherUser, day, period, roomLabel, code, name] of SLOTS) {
    const classroomId = classroomByLabel[roomLabel];
    const teacherId = teacherIdByUser[teacherUser];
    if (!classroomId || !teacherId) continue;

    // Find or create subject in that classroom
    const [subRows] = await pool.execute(
      'SELECT id FROM subjects WHERE classroom_id = ? AND subject_code = ? LIMIT 1',
      [classroomId, code]
    );
    let subjectId;
    if (subRows.length > 0) {
      subjectId = subRows[0].id;
    } else {
      const [insSub] = await pool.execute(
        `INSERT INTO subjects (subject_code, subject_name, credit, classroom_id, teacher_id, term)
         VALUES (?, ?, 1.0, ?, ?, 0)`,
        [code, name, classroomId, teacherId]
      );
      subjectId = insSub.insertId;
      createdSubjects += 1;

      const defaults = [
        ['คะแนนเก็บหน่วยที่ 1', 'collect', 25, 1],
        ['คะแนนเก็บหน่วยที่ 2', 'collect', 25, 2],
        ['ชิ้นงาน / การบ้าน', 'collect', 20, 3],
        ['สอบปลายภาค/ปลายปี', 'exam', 30, 4]
      ];
      for (const item of defaults) {
        await pool.execute(
          `INSERT INTO score_items (subject_id, title, category, max_score, sort_order)
           VALUES (?, ?, ?, ?, ?)`,
          [subjectId, item[0], item[1], item[2], item[3]]
        );
      }
    }

    const [startTime, endTime] = PERIODS[period];
    const [dupSlot] = await pool.execute(
      `SELECT id FROM class_schedules
       WHERE classroom_id = ? AND day_of_week = ? AND period_no = ? AND subject_id = ? LIMIT 1`,
      [classroomId, day, period, subjectId]
    );
    if (dupSlot.length === 0) {
      await pool.execute(
        `INSERT INTO class_schedules (classroom_id, subject_id, day_of_week, period_no, start_time, end_time, room_label)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [classroomId, subjectId, day, period, startTime, endTime, roomLabel]
      );
      createdSlots += 1;
    }
  }

  console.log(`Done! createdTeachers=${createdTeachers}, createdSubjects=${createdSubjects}, createdSlots=${createdSlots}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('Import error:', err);
  process.exit(1);
});
