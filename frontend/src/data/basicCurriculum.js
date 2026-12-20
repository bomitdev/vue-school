/**
 * โครงสร้างรายวิชาพื้นฐาน 8 กลุ่มสาระการเรียนรู้ ระดับประถมศึกษาปีที่ 1–6
 * ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พุทธศักราช 2551 (ฉบับปรับปรุง พ.ศ. 2560)
 */

const BASIC_SUBJECT_BLUEPRINTS = [
  {
    learning_area: 'ภาษาไทย',
    codePrefix: 'ท1',
    codeSuffix: '101',
    nameBase: 'ภาษาไทย',
    credit: 5.0
  },
  {
    learning_area: 'คณิตศาสตร์',
    codePrefix: 'ค1',
    codeSuffix: '101',
    nameBase: 'คณิตศาสตร์',
    credit: 5.0
  },
  {
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    codePrefix: 'ว1',
    codeSuffix: '101',
    nameBase: 'วิทยาศาสตร์และเทคโนโลยี',
    credit: 2.0
  },
  {
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    codePrefix: 'ว1',
    codeSuffix: '102',
    nameBase: 'เทคโนโลยี (วิทยาการคำนวณ)',
    credit: 1.0
  },
  {
    learning_area: 'สังคมศึกษา ศาสนา และวัฒนธรรม',
    codePrefix: 'ส1',
    codeSuffix: '101',
    nameBase: 'สังคมศึกษา ศาสนา และวัฒนธรรม',
    credit: 2.0
  },
  {
    learning_area: 'สังคมศึกษา ศาสนา และวัฒนธรรม',
    codePrefix: 'ส1',
    codeSuffix: '102',
    nameBase: 'ประวัติศาสตร์',
    credit: 1.0
  },
  {
    learning_area: 'สุขศึกษาและพลศึกษา',
    codePrefix: 'พ1',
    codeSuffix: '101',
    nameBase: 'สุขศึกษาและพลศึกษา',
    credit: 1.0
  },
  {
    learning_area: 'ศิลปะ',
    codePrefix: 'ศ1',
    codeSuffix: '101',
    nameBase: 'ศิลปะ (ทัศนศิลป์ ดนตรี นาฏศิลป์)',
    credit: 1.0
  },
  {
    learning_area: 'การงานอาชีพ',
    codePrefix: 'ง1',
    codeSuffix: '101',
    nameBase: 'การงานอาชีพ',
    credit: 1.0
  },
  {
    learning_area: 'ภาษาต่างประเทศ',
    codePrefix: 'อ1',
    codeSuffix: '101',
    nameBase: 'ภาษาอังกฤษ (Smile)',
    credit: 2.0
  }
]

/**
 * แปลงชื่อระดับชั้น เช่น "ป.4" หรือ "4" เป็นเลขชั้น 1-6
 */
export function parseGradeNumber(gradeLevel) {
  if (typeof gradeLevel === 'number' && gradeLevel >= 1 && gradeLevel <= 6) {
    return gradeLevel
  }
  const match = String(gradeLevel || '').match(/[1-6]/)
  return match ? Number(match[0]) : null
}

/**
 * คืนค่ารายวิชาพื้นฐานทั้ง 8 กลุ่มสาระสำหรับระดับชั้น ป.1–ป.6
 */
export function getBasicSubjectsForGrade(gradeLevel) {
  const grade = parseGradeNumber(gradeLevel)
  if (!grade) return []

  return BASIC_SUBJECT_BLUEPRINTS.map((item) => ({
    learning_area: item.learning_area,
    subject_code: `${item.codePrefix}${grade}${item.codeSuffix}`,
    subject_name: `${item.nameBase} ป.${grade}`,
    credit: item.credit
  }))
}
