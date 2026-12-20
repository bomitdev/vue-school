const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const authRoutes = require('./routes/authRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const classroomRoutes = require('./routes/classroomRoutes');
const studentRoutes = require('./routes/studentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const subjectGradeRoutes = require('./routes/subjectGradeRoutes');
const evaluationRoutes = require('./routes/evaluationRoutes');
const schoolRoutes = require('./routes/schoolRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');

const app = express();
const PORT = Number(process.env.PORT || 3333);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'vue-school-backend' });
});

app.use('/api/auth', authRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/classrooms', classroomRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/subjects', subjectGradeRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.use('/api/school', schoolRoutes);
app.use('/api/schedules', scheduleRoutes);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Vue-School Backend API running on all interfaces at http://0.0.0.0:${PORT}`);
});
