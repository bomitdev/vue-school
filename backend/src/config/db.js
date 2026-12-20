const path = require('path');
const mysql = require('mysql2');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const rawPool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'vue_school_db',
  charset: 'utf8mb4',
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// บังคับ SET NAMES utf8mb4 ทุกครั้งที่เปิด Connection ใหม่
// เพื่อรองรับเครื่องที่ตั้งค่า MySQL Server เริ่มต้นเป็น tis620 (เช่น BMS/HOSxP) โดยไม่กระทบฐานข้อมูลอื่น
rawPool.on('connection', (connection) => {
  connection.query('SET NAMES utf8mb4');
});

module.exports = rawPool.promise();
