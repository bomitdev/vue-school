<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import http from '../api/http'
import { useAuthStore } from '../stores/auth'
import { useClassroomStore } from '../stores/classroom'
import {
  Users,
  School,
  BookOpen,
  CalendarCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  UserCheck
} from 'lucide-vue-next'

const router = useRouter()
const auth = useAuthStore()
const classroomStore = useClassroomStore()

const loading = ref(true)
const summary = ref({
  today: '',
  counts: { total_classrooms: 0, total_students: 0, total_subjects: 0 },
  classroomToday: [],
  todayAlerts: [],
  lowAttendance: []
})

const statusMeta = {
  late: { label: 'มาสาย', cls: 'bg-amber-100 text-amber-800' },
  sick: { label: 'ลาป่วย', cls: 'bg-sky-100 text-sky-800' },
  personal: { label: 'ลากิจ', cls: 'bg-purple-100 text-purple-800' },
  absent: { label: 'ขาดเรียน', cls: 'bg-rose-100 text-rose-800' }
}

async function fetchSummary() {
  loading.value = true
  try {
    const { data } = await http.get('/dashboard/summary')
    summary.value = data
  } finally {
    loading.value = false
  }
}

function goCheckAttendance(classroomId) {
  classroomStore.selectClassroom(classroomId)
  router.push('/attendance')
}

onMounted(fetchSummary)
</script>

<template>
  <div class="space-y-6">
    <!-- Pending Teacher Approval Banner for Admin -->
    <div
      v-if="auth.isAdmin && Number(summary.counts.pending_teachers) > 0"
      class="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
    >
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-amber-500 text-white font-extrabold flex items-center justify-center shrink-0">
          {{ summary.counts.pending_teachers }}
        </div>
        <div>
          <p class="font-bold text-amber-950 text-sm md:text-base">
            มีคุณครูลงทะเบียนใหม่ รอการอนุมัติ {{ summary.counts.pending_teachers }} ท่าน
          </p>
          <p class="text-xs text-amber-800">
            กรุณาตรวจสอบรายชื่อและกดอนุมัติเพื่อให้คุณครูสามารถเข้าสู่ระบบได้
          </p>
        </div>
      </div>
      <button
        @click="router.push('/teachers')"
        class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold shrink-0"
      >
        ไปที่หน้าอนุมัติบัญชีครู
      </button>
    </div>

    <!-- Top Banner -->
    <div class="bg-gradient-to-r from-indigo-600 to-sky-600 rounded-3xl p-6 md:p-8 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <span class="inline-block px-3 py-1 bg-white/20 rounded-full text-xs font-medium mb-2">
          ประจำวันที่ {{ summary.today || 'วันนี้' }}
        </span>
        <h2 class="text-2xl md:text-3xl font-bold">ภาพรวมห้องเรียนวันนี้</h2>
        <p class="text-indigo-100 text-sm mt-1">
          ตรวจสอบการเช็คชื่อรายวัน สถานะนักเรียนลา/ขาด และความคืบหน้างานวิชาการ
        </p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button
          @click="router.push('/attendance')"
          class="px-4 py-2.5 bg-white text-indigo-700 font-semibold rounded-xl shadow-sm hover:bg-indigo-50 text-sm flex items-center gap-2"
        >
          <CalendarCheck class="w-4 h-4" />
          <span>เช็คชื่อวันนี้</span>
        </button>
        <button
          @click="router.push('/grades')"
          class="px-4 py-2.5 bg-indigo-500/40 hover:bg-indigo-500/60 border border-white/30 text-white font-semibold rounded-xl text-sm flex items-center gap-2"
        >
          <BookOpen class="w-4 h-4" />
          <span>กรอกคะแนน/ตัดเกรด</span>
        </button>
      </div>
    </div>

    <!-- Quick Stats -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
        <div class="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <School class="w-6 h-6" />
        </div>
        <div>
          <p class="text-xs md:text-sm text-slate-500">ห้องเรียน</p>
          <p class="text-xl md:text-2xl font-bold text-slate-800">{{ summary.counts.total_classrooms }} ห้อง</p>
        </div>
      </div>

      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
        <div class="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <Users class="w-6 h-6" />
        </div>
        <div>
          <p class="text-xs md:text-sm text-slate-500">นักเรียนทั้งหมด</p>
          <p class="text-xl md:text-2xl font-bold text-slate-800">{{ summary.counts.total_students }} คน</p>
        </div>
      </div>

      <div class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4">
        <div class="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <BookOpen class="w-6 h-6" />
        </div>
        <div>
          <p class="text-xs md:text-sm text-slate-500">รายวิชาที่เปิดสอน</p>
          <p class="text-xl md:text-2xl font-bold text-slate-800">{{ summary.counts.total_subjects }} วิชา</p>
        </div>
      </div>

      <div
        @click="router.push('/teachers')"
        class="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center gap-4 cursor-pointer hover:border-indigo-300 transition-colors"
      >
        <div class="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
          <UserCheck class="w-6 h-6" />
        </div>
        <div>
          <p class="text-xs md:text-sm text-slate-500">คุณครูในระบบ</p>
          <p class="text-xl md:text-2xl font-bold text-slate-800">{{ summary.counts.total_teachers || 1 }} ท่าน</p>
        </div>
      </div>
    </div>

    <!-- Classroom Attendance Status Today -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 md:p-6">
      <h3 class="text-lg font-bold text-slate-800 mb-4">สถานะการเช็คชื่อรายห้องเรียน (วันนี้)</h3>
      <div v-if="loading" class="text-sm text-slate-500 py-4">กำลังโหลดข้อมูล...</div>
      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="room in summary.classroomToday"
          :key="room.classroom_id"
          class="border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4 hover:border-indigo-300 transition-colors"
        >
          <div class="flex items-start justify-between">
            <div>
              <h4 class="font-bold text-slate-800 text-lg">
                ชั้น {{ room.grade_level }}/{{ room.room_number }}
              </h4>
              <p class="text-xs text-slate-500">
                นักเรียน {{ room.total_students }} คน
                <span v-if="room.homeroom_teacher_name">• ประจำชั้น: {{ room.homeroom_teacher_name }}</span>
              </p>
              <p v-if="room.recorded_by_name" class="text-[11px] text-emerald-700 font-medium mt-0.5">
                ผู้เช็คชื่อล่าสุด: {{ room.recorded_by_name }}
              </p>
            </div>
            <span
              v-if="Number(room.recorded_count) > 0"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700"
            >
              <CheckCircle2 class="w-3.5 h-3.5" /> เช็คชื่อแล้ว
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700"
            >
              <Clock class="w-3.5 h-3.5" /> รอเช็คชื่อวันนี้
            </span>
          </div>

          <div class="grid grid-cols-4 gap-2 text-center bg-slate-50 rounded-xl p-2.5 text-xs">
            <div>
              <p class="text-slate-500">มาเรียน</p>
              <p class="font-bold text-emerald-600 text-base">{{ room.present_count || 0 }}</p>
            </div>
            <div>
              <p class="text-slate-500">สาย</p>
              <p class="font-bold text-amber-600 text-base">{{ room.late_count || 0 }}</p>
            </div>
            <div>
              <p class="text-slate-500">ลา</p>
              <p class="font-bold text-sky-600 text-base">{{ room.leave_count || 0 }}</p>
            </div>
            <div>
              <p class="text-slate-500">ขาด</p>
              <p class="font-bold text-rose-600 text-base">{{ room.absent_count || 0 }}</p>
            </div>
          </div>

          <button
            @click="goCheckAttendance(room.classroom_id)"
            class="w-full py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-sm transition-colors"
          >
            {{ Number(room.recorded_count) > 0 ? 'ดู / แก้ไขการเช็คชื่อ' : 'กดเพื่อเช็คชื่อห้องนี้' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom 2 Columns: Today's Absent/Leave & Low Attendance Warning -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Today's Absent / Leave / Late -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <h3 class="font-bold text-slate-800 mb-3">นักเรียนที่ลา / มาสาย / ขาดเรียนวันนี้</h3>
        <div v-if="summary.todayAlerts.length === 0" class="text-sm text-slate-500 py-6 text-center bg-slate-50 rounded-xl">
          วันนี้ยังไม่มีรายการลา สาย หรือขาดเรียน
        </div>
        <ul v-else class="divide-y divide-slate-100">
          <li
            v-for="item in summary.todayAlerts"
            :key="item.student_id"
            class="py-3 flex items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-800">
                {{ item.grade_level }}/{{ item.room_number }} เลขที่ {{ item.student_number }} •
                {{ item.prefix }}{{ item.first_name }} {{ item.last_name }}
              </p>
              <p v-if="item.note" class="text-xs text-slate-500">หมายเหตุ: {{ item.note }}</p>
            </div>
            <span
              class="px-2.5 py-1 rounded-full text-xs font-semibold shrink-0"
              :class="statusMeta[item.status]?.cls || 'bg-slate-100 text-slate-700'"
            >
              {{ statusMeta[item.status]?.label || item.status }}
            </span>
          </li>
        </ul>
      </div>

      <!-- Low Attendance Alert (< 80%) -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
        <div class="flex items-center gap-2 mb-3">
          <AlertTriangle class="w-5 h-5 text-rose-500" />
          <h3 class="font-bold text-slate-800">แจ้งเตือนนักเรียนเวลาเรียนต่ำกว่า 80%</h3>
        </div>
        <div v-if="summary.lowAttendance.length === 0" class="text-sm text-emerald-700 py-6 text-center bg-emerald-50/60 rounded-xl">
          นักเรียนทุกคนมีเวลาเรียนผ่านเกณฑ์ 80%
        </div>
        <ul v-else class="divide-y divide-slate-100">
          <li
            v-for="stu in summary.lowAttendance"
            :key="stu.student_id"
            class="py-3 flex items-center justify-between gap-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-800">
                {{ stu.grade_level }}/{{ stu.room_number }} เลขที่ {{ stu.student_number }} •
                {{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}
              </p>
              <p class="text-xs text-slate-500">
                มาเรียน {{ stu.attended_days }} จาก {{ stu.total_days }} วัน
              </p>
            </div>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700">
              {{ stu.attendance_rate }}%
            </span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
