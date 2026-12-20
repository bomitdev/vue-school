SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS vue_school_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE vue_school_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS development_evals;
DROP TABLE IF EXISTS student_scores;
DROP TABLE IF EXISTS score_items;
DROP TABLE IF EXISTS subjects;
DROP TABLE IF EXISTS attendances;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS classrooms;
DROP TABLE IF EXISTS teachers;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. ตารางคุณครู
CREATE TABLE teachers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  position_title VARCHAR(100) DEFAULT 'ครูผู้สอน',
  role VARCHAR(30) NOT NULL DEFAULT 'teacher',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'approved',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. ตารางห้องเรียน (ป.1 - ป.6)
CREATE TABLE classrooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  grade_level VARCHAR(20) NOT NULL,
  room_number VARCHAR(20) NOT NULL,
  academic_year INT NOT NULL DEFAULT 2569,
  homeroom_teacher_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_classroom (grade_level, room_number, academic_year),
  CONSTRAINT fk_classroom_teacher FOREIGN KEY (homeroom_teacher_id)
    REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. ตารางนักเรียน
CREATE TABLE students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_code VARCHAR(30) NOT NULL UNIQUE,
  student_number INT NOT NULL,
  prefix VARCHAR(20) NOT NULL DEFAULT 'ด.ช.',
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  classroom_id INT NOT NULL,
  guardian_phone VARCHAR(30) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_student_classroom FOREIGN KEY (classroom_id)
    REFERENCES classrooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. ตารางเช็คชื่อรายวัน
CREATE TABLE attendances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'present',
  note VARCHAR(255) DEFAULT '',
  recorded_by INT DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_student_date (student_id, attendance_date),
  KEY idx_attendance_date (attendance_date),
  CONSTRAINT fk_attendance_student FOREIGN KEY (student_id)
    REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_teacher FOREIGN KEY (recorded_by)
    REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. ตารางรายวิชา
-- term: 0 = รายปีการศึกษา (มาตรฐานประถมฯ), 1 = ภาคเรียนที่ 1, 2 = ภาคเรียนที่ 2
CREATE TABLE subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  subject_code VARCHAR(30) NOT NULL,
  subject_name VARCHAR(150) NOT NULL,
  credit DECIMAL(3,1) NOT NULL DEFAULT 1.0,
  classroom_id INT NOT NULL,
  teacher_id INT DEFAULT NULL,
  term INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_subject_classroom FOREIGN KEY (classroom_id)
    REFERENCES classrooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_subject_teacher FOREIGN KEY (teacher_id)
    REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. ตารางช่องคะแนนเก็บ/สอบของแต่ละวิชา
CREATE TABLE score_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  subject_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'collect',
  max_score DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  sort_order INT NOT NULL DEFAULT 1,
  CONSTRAINT fk_score_item_subject FOREIGN KEY (subject_id)
    REFERENCES subjects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. ตารางคะแนนรายบุคคล
CREATE TABLE student_scores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  score_item_id INT NOT NULL,
  student_id INT NOT NULL,
  score DECIMAL(5,2) DEFAULT NULL,
  recorded_by INT DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_item_student (score_item_id, student_id),
  CONSTRAINT fk_score_item FOREIGN KEY (score_item_id)
    REFERENCES score_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_score_student FOREIGN KEY (student_id)
    REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_score_teacher FOREIGN KEY (recorded_by)
    REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. ตารางประเมินพัฒนาการ คุณลักษณะอันพึงประสงค์ 8 ข้อ และ อ่าน คิดวิเคราะห์ เขียน (0-3)
CREATE TABLE development_evals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  academic_year INT NOT NULL DEFAULT 2569,
  reading_thinking_writing TINYINT NOT NULL DEFAULT 3,
  c1_nation TINYINT NOT NULL DEFAULT 3,
  c2_honesty TINYINT NOT NULL DEFAULT 3,
  c3_discipline TINYINT NOT NULL DEFAULT 3,
  c4_learning TINYINT NOT NULL DEFAULT 3,
  c5_sufficiency TINYINT NOT NULL DEFAULT 3,
  c6_commitment TINYINT NOT NULL DEFAULT 3,
  c7_thai_identity TINYINT NOT NULL DEFAULT 3,
  c8_public_mind TINYINT NOT NULL DEFAULT 3,
  desirable_overall TINYINT NOT NULL DEFAULT 3,
  activity_result VARCHAR(20) NOT NULL DEFAULT 'ผ',
  teacher_comment VARCHAR(255) DEFAULT '',
  recorded_by INT DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_eval_student_year (student_id, academic_year),
  CONSTRAINT fk_eval_student FOREIGN KEY (student_id)
    REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_eval_teacher FOREIGN KEY (recorded_by)
    REFERENCES teachers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
