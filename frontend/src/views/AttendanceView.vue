<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import * as XLSX from 'xlsx'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import {
  CalendarCheck,
  BarChart3,
  Save,
  CheckCheck,
  Download,
  CheckCircle2,
  AlertCircle,
  BookOpenCheck,
  Clock
} from 'lucide-vue-next'

const route = useRoute()
const classroomStore = useClassroomStore()

const activeTab = ref('daily') // 'daily' | 'stats'
const selectedDate = ref(new Date().toISOString().slice(0, 10))
const selectedMonth = ref('') // '' = ทั้งหมด
const attendanceClassroomId = ref(0)
const subjects = ref([])
const selectedSubjectId = ref(0)
const currentScheduleSlot = ref(null)
const todayScheduleSlots = ref([])

const availableClassrooms = computed(() =>
  classroomStore.gradeClassrooms.length > 0 ? classroomStore.gradeClassrooms : classroomStore.classrooms
)

const activeAttendanceClassroom = computed(() =>
  availableClassrooms.value.find((c) => c.id === attendanceClassroomId.value) || classroomStore.selectedClassroom || null
)

const selectedSubject = computed(() =>
  subjects.value.find((s) => s.id === selectedSubjectId.value) || null
)

const isRecorded = ref(false)
const lastRecordedBy = ref('')
const records = ref([])
const statsRows = ref([])
const loading = ref(false)
const saving = ref(false)
const toastMsg = ref('')

const statusOptions = [
  { value: 'present', label: 'มาเรียน', activeCls: 'bg-emerald-600 text-white border-emerald-600 shadow-xs' },
  { value: 'late', label: 'สาย', activeCls: 'bg-amber-500 text-white border-amber-500 shadow-xs' },
  { value: 'sick', label: 'ลาป่วย', activeCls: 'bg-sky-600 text-white border-sky-600 shadow-xs' },
  { value: 'personal', label: 'ลากิจ', activeCls: 'bg-purple-600 text-white border-purple-600 shadow-xs' },
  { value: 'absent', label: 'ขาด', activeCls: 'bg-rose-600 text-white border-rose-600 shadow-xs' }
]

const dailyCounts = computed(() => {
  const c = { present: 0, late: 0, sick: 0, personal: 0, absent: 0 }
  for (const r of records.value) {
    c[r.status] = (c[r.status] || 0) + 1
  }
  return c
})

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3000)
}

function formatTeacherBadge(name) {
  if (!name) return ''
  return /^(คุณครู|ครู|นาย|นางสาว|นาง)/.test(name) ? name : `ครู${name}`
}

function getScheduleDayAndTime(dateStr) {
  const parts = String(dateStr || '').split('-').map(Number)
  const d = parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date()
  const jsDay = d.getDay()
  const day = jsDay === 0 ? 7 : jsDay
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const time = dateStr === todayStr
    ? `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    : '00:00:00'
  const dayNames = ['', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์', 'วันอาทิตย์']
  return { day, time, dayLabel: dayNames[day] || '', isToday: dateStr === todayStr }
}

const selectedDayLabel = computed(() => getScheduleDayAndTime(selectedDate.value).dayLabel)

async function fetchSubjectsForAttendance(preferredSubjectId = 0) {
  const roomId = attendanceClassroomId.value || classroomStore.selectedClassroomId
  if (!roomId) {
    subjects.value = []
    selectedSubjectId.value = 0
    currentScheduleSlot.value = null
    todayScheduleSlots.value = []
    return
  }
  try {
    const { day, time, isToday } = getScheduleDayAndTime(selectedDate.value)

    const [subRes, schedRes] = await Promise.all([
      http.get('/subjects', { params: { classroom_id: roomId } }),
      http.get('/schedules/current', { params: { classroom_id: roomId, day, time } }).catch(() => ({ data: { currentSlot: null, todaySlots: [] } }))
    ])

    const data = subRes.data
    subjects.value = data
    currentScheduleSlot.value = isToday ? (schedRes.data?.currentSlot || null) : null
    todayScheduleSlots.value = schedRes.data?.todaySlots || []

    if (data.length > 0) {
      if (preferredSubjectId && data.some((s) => s.id === Number(preferredSubjectId))) {
        selectedSubjectId.value = Number(preferredSubjectId)
      } else if (currentScheduleSlot.value && data.some((s) => s.id === currentScheduleSlot.value.subject_id)) {
        selectedSubjectId.value = currentScheduleSlot.value.subject_id
      } else if (todayScheduleSlots.value.length > 0 && data.some((s) => s.id === todayScheduleSlots.value[0].subject_id)) {
        selectedSubjectId.value = todayScheduleSlots.value[0].subject_id
      } else if (!data.some((s) => s.id === selectedSubjectId.value)) {
        selectedSubjectId.value = data[0].id
      }
    } else {
      selectedSubjectId.value = 0
    }
  } catch {
    subjects.value = []
    selectedSubjectId.value = 0
    currentScheduleSlot.value = null
    todayScheduleSlots.value = []
  }
}

async function fetchDailyAttendance() {
  const roomId = attendanceClassroomId.value || classroomStore.selectedClassroomId
  if (!roomId) return
  loading.value = true
  try {
    const { data } = await http.get('/attendance', {
      params: {
        classroom_id: roomId,
        date: selectedDate.value,
        subject_id: selectedSubjectId.value || 0
      }
    })
    isRecorded.value = data.is_recorded
    lastRecordedBy.value = data.last_recorded_by || ''
    records.value = data.students
  } finally {
    loading.value = false
  }
}

async function fetchStats() {
  const roomId = attendanceClassroomId.value || classroomStore.selectedClassroomId
  if (!roomId) return
  loading.value = true
  try {
    const { data } = await http.get('/attendance/stats', {
      params: {
        classroom_id: roomId,
        subject_id: selectedSubjectId.value || 0,
        month: selectedMonth.value || undefined
      }
    })
    statsRows.value = data
  } finally {
    loading.value = false
  }
}

function markAllPresent() {
  for (const r of records.value) {
    r.status = 'present'
  }
}

async function saveAttendance() {
  if (records.value.length === 0) return
  saving.value = true
  try {
    await http.post('/attendance/bulk', {
      date: selectedDate.value,
      subject_id: selectedSubjectId.value || 0,
      records: records.value.map((r) => ({
        student_id: r.student_id,
        status: r.status,
        note: r.note
      }))
    })
    isRecorded.value = true
    await fetchDailyAttendance()
    showToast('บันทึกการเช็คชื่อเรียบร้อยแล้ว!')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกการเช็คชื่อได้')
  } finally {
    saving.value = false
  }
}

function exportStatsExcel() {
  const room = classroomStore.selectedClassroom
  const roomName = room ? `${room.grade_level}-${room.room_number}` : 'classroom'
  const exportData = statsRows.value.map((r) => ({
    'เลขที่': r.student_number,
    'รหัสนักเรียน': r.student_code,
    'ชื่อ-นามสกุล': `${r.prefix}${r.first_name} ${r.last_name}`,
    'วันที่มีบันทึกทั้งหมด': r.total_days,
    'มาเรียน': r.present_days,
    'มาสาย': r.late_days,
    'ลาป่วย': r.sick_days,
    'ลากิจ': r.personal_days,
    'ขาดเรียน': r.absent_days,
    'เวลาเรียน (%)': r.attendance_rate,
    'สถานะสิทธิ์สอบ': r.is_risk ? 'ต่ำกว่า 80% (ต้องติดตาม)' : 'ปกติ'
  }))

  const ws = XLSX.utils.json_to_sheet(exportData)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'สถิติเวลาเรียน')
  XLSX.writeFile(wb, `สถิติเวลาเรียน_${roomName}.xlsx`)
}

watch(() => classroomStore.selectedClassroomId, (val) => {
  if (val && !attendanceClassroomId.value) {
    attendanceClassroomId.value = val
  }
})

watch([attendanceClassroomId, selectedDate], async () => {
  await fetchSubjectsForAttendance()
  if (activeTab.value === 'daily') {
    fetchDailyAttendance()
  } else {
    fetchStats()
  }
})

watch(
  [selectedSubjectId, activeTab, selectedMonth],
  () => {
    if (activeTab.value === 'daily') {
      fetchDailyAttendance()
    } else {
      fetchStats()
    }
  }
)

onMounted(async () => {
  await classroomStore.fetchGradeClassrooms()
  const qRoomId = Number(route.query.classroom_id || 0)
  const qSubId = Number(route.query.subject_id || 0)
  if (qRoomId && availableClassrooms.value.some((r) => r.id === qRoomId)) {
    attendanceClassroomId.value = qRoomId
  } else if (classroomStore.selectedClassroomId) {
    attendanceClassroomId.value = classroomStore.selectedClassroomId
  } else if (availableClassrooms.value.length > 0) {
    attendanceClassroomId.value = availableClassrooms.value[0].id
  }
  await fetchSubjectsForAttendance(qSubId)
  fetchDailyAttendance()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header & Tabs -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800">
          ระบบเช็คชื่อและสถิติเวลาเรียน
          <span v-if="activeAttendanceClassroom" class="text-indigo-600">
            ({{ activeAttendanceClassroom.grade_level }}/{{ activeAttendanceClassroom.room_number }})
          </span>
        </h2>
        <p class="text-sm text-slate-500">
          ค่าเริ่มต้นเป็น "มาเรียน" ทั้งห้อง กดเลือกเฉพาะนักเรียนที่ สาย / ลา / ขาด แล้วกดบันทึกได้เลย
        </p>
      </div>

      <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start">
        <button
          @click="activeTab = 'daily'"
          class="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
          :class="activeTab === 'daily' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'"
        >
          <CalendarCheck class="w-4 h-4" />
          <span>เช็คชื่อรายวัน</span>
        </button>
        <button
          @click="activeTab = 'stats'"
          class="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
          :class="activeTab === 'stats' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'"
        >
          <BarChart3 class="w-4 h-4" />
          <span>สถิติเวลาเรียน (%)</span>
        </button>
      </div>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2"
    >
      <CheckCircle2 class="w-5 h-5 text-emerald-600" />
      <span>{{ toastMsg }}</span>
    </div>

    <!-- Classroom & Subject Selector Bar -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3">
      <div v-if="availableClassrooms.length > 0" class="flex flex-wrap items-center gap-2">
        <span class="text-xs font-semibold text-slate-500 mr-1">ห้องเรียนที่สอน / ดูแล:</span>
        <button
          v-for="room in availableClassrooms"
          :key="room.id"
          type="button"
          @click="attendanceClassroomId = room.id"
          class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
          :class="attendanceClassroomId === room.id
            ? 'bg-indigo-600 text-white border-indigo-600'
            : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'"
        >
          {{ room.grade_level }}/{{ room.room_number }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <label class="text-sm font-semibold text-slate-700 flex items-center gap-1.5 shrink-0">
          <BookOpenCheck class="w-4 h-4 text-indigo-600" />
          <span>รายวิชาที่เช็คชื่อ:</span>
        </label>
        <select
          v-model="selectedSubjectId"
          class="flex-1 min-w-[240px] max-w-md border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option v-if="subjects.length === 0" :value="0">เช็คชื่อรวมประจำห้อง (ยังไม่มีรายวิชา)</option>
          <optgroup v-if="todayScheduleSlots.length > 0" :label="`ตามตารางเรียน${selectedDayLabel}`">
            <option v-for="slot in todayScheduleSlots" :key="'slot-' + slot.id" :value="slot.subject_id">
              คาบ {{ slot.period_no }} ({{ String(slot.start_time).slice(0, 5) }}-{{ String(slot.end_time).slice(0, 5) }}) • {{ slot.subject_code }} {{ slot.subject_name }}
            </option>
          </optgroup>
          <optgroup label="รายวิชาทั้งหมดในห้อง">
            <option v-for="sub in subjects" :key="sub.id" :value="sub.id">
              {{ sub.subject_code }} {{ sub.subject_name }}{{ sub.teacher_name ? ` (${formatTeacherBadge(sub.teacher_name)})` : '' }}
            </option>
          </optgroup>
        </select>
        <span v-if="selectedSubject?.teacher_name" class="text-xs text-slate-500">
          ครูประจำวิชา: <strong class="text-slate-700">{{ selectedSubject.teacher_name }}</strong>
        </span>
        <span
          v-if="currentScheduleSlot && currentScheduleSlot.subject_id === selectedSubjectId"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
        >
          <Clock class="w-3.5 h-3.5" />
          ตรงกับตารางเรียนตอนนี้ (คาบที่ {{ currentScheduleSlot.period_no }} • {{ String(currentScheduleSlot.start_time).slice(0, 5) }}-{{ String(currentScheduleSlot.end_time).slice(0, 5) }})
        </span>
      </div>

      <!-- Selected Date's Timetable Quick Pills -->
      <div v-if="todayScheduleSlots.length > 0" class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
        <span class="text-[11px] font-semibold text-slate-500 mr-1">ตารางเรียน{{ selectedDayLabel }}:</span>
        <button
          v-for="slot in todayScheduleSlots"
          :key="slot.id"
          type="button"
          @click="selectedSubjectId = slot.subject_id"
          class="px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors inline-flex items-center gap-1"
          :class="slot.subject_id === selectedSubjectId
            ? 'bg-indigo-50 border-indigo-400 text-indigo-700 font-semibold'
            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'"
        >
          <span>คาบ {{ slot.period_no }} ({{ String(slot.start_time).slice(0, 5) }}) {{ slot.subject_name }}</span>
          <span
            v-if="currentScheduleSlot?.id === slot.id"
            class="w-1.5 h-1.5 rounded-full bg-emerald-500"
            title="กำลังเรียนตอนนี้"
          ></span>
        </button>
      </div>
      <p v-else class="text-[11px] text-slate-400 pt-1 border-t border-slate-100">
        ไม่มีคาบเรียนในตารางของ{{ selectedDayLabel }} (สามารถเลือกรายวิชาจากรายการด้านบนได้)
      </p>
    </div>

    <!-- TAB 1: DAILY ATTENDANCE -->
    <div v-if="activeTab === 'daily'" class="space-y-4">
      <!-- Controls Bar -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-3">
          <label class="text-sm font-semibold text-slate-700">วันที่เช็คชื่อ:</label>
          <input
            v-model="selectedDate"
            type="date"
            class="border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <span
            v-if="isRecorded"
            class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
          >
            <CheckCircle2 class="w-3.5 h-3.5" />
            บันทึกแล้ว<template v-if="lastRecordedBy"> (โดย {{ lastRecordedBy }})</template>
          </span>
          <span
            v-else
            class="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200"
          >
            <AlertCircle class="w-3.5 h-3.5" /> ยังไม่ได้กดบันทึกสำหรับวันนี้
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            @click="markAllPresent"
            class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-1.5"
          >
            <CheckCheck class="w-4 h-4 text-emerald-600" />
            <span>ตั้งเป็นมาเรียนทั้งห้อง</span>
          </button>
          <button
            @click="saveAttendance"
            :disabled="saving || records.length === 0"
            class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 shadow-sm"
          >
            <Save class="w-4 h-4" />
            <span>{{ saving ? 'กำลังบันทึก...' : 'บันทึกเช็คชื่อ' }}</span>
          </button>
        </div>
      </div>

      <!-- Summary Counters -->
      <div class="grid grid-cols-5 gap-2 md:gap-4">
        <div class="bg-emerald-50 border border-emerald-200/70 rounded-xl p-3 text-center">
          <p class="text-xs text-emerald-700 font-medium">มาเรียน</p>
          <p class="text-xl font-bold text-emerald-800">{{ dailyCounts.present }}</p>
        </div>
        <div class="bg-amber-50 border border-amber-200/70 rounded-xl p-3 text-center">
          <p class="text-xs text-amber-700 font-medium">มาสาย</p>
          <p class="text-xl font-bold text-amber-800">{{ dailyCounts.late }}</p>
        </div>
        <div class="bg-sky-50 border border-sky-200/70 rounded-xl p-3 text-center">
          <p class="text-xs text-sky-700 font-medium">ลาป่วย</p>
          <p class="text-xl font-bold text-sky-800">{{ dailyCounts.sick }}</p>
        </div>
        <div class="bg-purple-50 border border-purple-200/70 rounded-xl p-3 text-center">
          <p class="text-xs text-purple-700 font-medium">ลากิจ</p>
          <p class="text-xl font-bold text-purple-800">{{ dailyCounts.personal }}</p>
        </div>
        <div class="bg-rose-50 border border-rose-200/70 rounded-xl p-3 text-center">
          <p class="text-xs text-rose-700 font-medium">ขาดเรียน</p>
          <p class="text-xl font-bold text-rose-800">{{ dailyCounts.absent }}</p>
        </div>
      </div>

      <!-- Student Attendance Cards / Rows -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm divide-y divide-slate-100">
        <div v-if="loading" class="p-8 text-center text-slate-500 text-sm">กำลังโหลดรายชื่อ...</div>
        <div v-else-if="records.length === 0" class="p-8 text-center text-slate-500 text-sm">
          ไม่มีรายชื่อนักเรียนในห้องนี้
        </div>
        <div
          v-for="stu in records"
          :key="stu.student_id"
          class="p-3.5 md:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/60"
        >
          <div class="flex items-center gap-3">
            <span class="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
              {{ stu.student_number }}
            </span>
            <div>
              <p class="font-semibold text-slate-800 text-sm md:text-base">
                {{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}
              </p>
              <p class="text-xs text-slate-400">รหัส {{ stu.student_code }}</p>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <!-- One-Tap Status Pills -->
            <div class="grid grid-cols-5 sm:flex gap-1.5">
              <button
                v-for="opt in statusOptions"
                :key="opt.value"
                type="button"
                @click="stu.status = opt.value"
                class="px-2.5 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border transition-all text-center"
                :class="stu.status === opt.value
                  ? opt.activeCls
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'"
              >
                {{ opt.label }}
              </button>
            </div>

            <input
              v-model="stu.note"
              type="text"
              placeholder="หมายเหตุ (เช่น มีไข้)"
              class="border border-slate-200 rounded-xl px-3 py-1.5 text-xs w-full sm:w-44 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      </div>

      <!-- Bottom Floating/Sticky Save Button for Long Lists -->
      <div v-if="records.length > 0" class="flex justify-end">
        <button
          @click="saveAttendance"
          :disabled="saving"
          class="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center gap-2 shadow-md"
        >
          <Save class="w-4 h-4" />
          <span>{{ saving ? 'กำลังบันทึก...' : 'บันทึกการเช็คชื่อทั้งห้อง' }}</span>
        </button>
      </div>
    </div>

    <!-- TAB 2: ATTENDANCE STATISTICS -->
    <div v-else class="space-y-4">
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <label class="text-sm font-semibold text-slate-700">กรองตามเดือน:</label>
          <input
            v-model="selectedMonth"
            type="month"
            class="border border-slate-300 rounded-xl px-3 py-1.5 text-sm"
          />
          <button
            v-if="selectedMonth"
            @click="selectedMonth = ''"
            class="text-xs text-indigo-600 hover:underline font-medium"
          >
            ดูสะสมทั้งหมด
          </button>
        </div>

        <button
          @click="exportStatsExcel"
          :disabled="statsRows.length === 0"
          class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2"
        >
          <Download class="w-4 h-4" />
          <span>ส่งออก Excel (.xlsx)</span>
        </button>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th class="py-3 px-4 text-center w-16">เลขที่</th>
                <th class="py-3 px-4">ชื่อ - นามสกุล</th>
                <th class="py-3 px-3 text-center">วันทั้งหมด</th>
                <th class="py-3 px-3 text-center text-emerald-700">มา</th>
                <th class="py-3 px-3 text-center text-amber-700">สาย</th>
                <th class="py-3 px-3 text-center text-sky-700">ลาป่วย</th>
                <th class="py-3 px-3 text-center text-purple-700">ลากิจ</th>
                <th class="py-3 px-3 text-center text-rose-700">ขาด</th>
                <th class="py-3 px-4 text-center w-40">เวลาเรียน (%)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="row in statsRows" :key="row.student_id" class="hover:bg-slate-50/70">
                <td class="py-3 px-4 text-center font-bold">{{ row.student_number }}</td>
                <td class="py-3 px-4 font-medium text-slate-800">
                  {{ row.prefix }}{{ row.first_name }} {{ row.last_name }}
                </td>
                <td class="py-3 px-3 text-center">{{ row.total_days }}</td>
                <td class="py-3 px-3 text-center font-semibold text-emerald-600">{{ row.present_days }}</td>
                <td class="py-3 px-3 text-center font-semibold text-amber-600">{{ row.late_days }}</td>
                <td class="py-3 px-3 text-center font-semibold text-sky-600">{{ row.sick_days }}</td>
                <td class="py-3 px-3 text-center font-semibold text-purple-600">{{ row.personal_days }}</td>
                <td class="py-3 px-3 text-center font-semibold text-rose-600">{{ row.absent_days }}</td>
                <td class="py-3 px-4 text-center">
                  <span
                    class="inline-block px-2.5 py-1 rounded-full text-xs font-bold"
                    :class="row.is_risk ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'"
                  >
                    {{ row.attendance_rate }}%
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
