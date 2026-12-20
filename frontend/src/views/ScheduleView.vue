<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import { useAuthStore } from '../stores/auth'
import { useSchoolStore } from '../stores/school'
import {
  CalendarDays,
  Clock,
  PlusCircle,
  Pencil,
  Trash2,
  CheckCircle2,
  BookOpenCheck,
  CalendarCheck,
  X,
  Printer
} from 'lucide-vue-next'

const router = useRouter()
const classroomStore = useClassroomStore()
const auth = useAuthStore()
const schoolStore = useSchoolStore()

const viewMode = ref(auth.isAdmin ? 'all' : 'mine') // 'mine' | 'all'
const scheduleClassroomId = ref(0)
const schedules = ref([])
const subjects = ref([])
const currentInfo = ref({ currentSlot: null, nextSlot: null, todaySlots: [] })
const loading = ref(false)
const toastMsg = ref('')

const showModal = ref(false)
const editingId = ref(null)
const form = ref({
  day_of_week: 1,
  period_no: 1,
  start_time: '08:30',
  end_time: '09:30',
  subject_id: '',
  room_label: ''
})

const dayOptions = [
  { id: 1, label: 'วันจันทร์', short: 'จ.' },
  { id: 2, label: 'วันอังคาร', short: 'อ.' },
  { id: 3, label: 'วันพุธ', short: 'พ.' },
  { id: 4, label: 'วันพฤหัสบดี', short: 'พฤ.' },
  { id: 5, label: 'วันศุกร์', short: 'ศ.' },
  { id: 6, label: 'วันเสาร์', short: 'ส.' },
  { id: 7, label: 'วันอาทิตย์', short: 'อา.' }
]

const periodPresets = [
  { period: 1, start: '08:30', end: '09:30' },
  { period: 2, start: '09:31', end: '10:30' },
  { period: 3, start: '10:31', end: '11:30' },
  { period: 5, start: '12:30', end: '13:30' },
  { period: 6, start: '13:31', end: '14:30' },
  { period: 7, start: '14:31', end: '15:30' }
]

const availableClassrooms = computed(() =>
  classroomStore.gradeClassrooms.length > 0 ? classroomStore.gradeClassrooms : classroomStore.classrooms
)

const activeClassroom = computed(() =>
  availableClassrooms.value.find((c) => c.id === scheduleClassroomId.value) || classroomStore.selectedClassroom || null
)

const schedulesByDay = computed(() => {
  const map = {}
  for (const d of dayOptions) {
    map[d.id] = schedules.value.filter((s) => Number(s.day_of_week) === d.id)
  }
  return map
})

const timetableDays = [
  { id: 1, label: 'จันทร์' },
  { id: 2, label: 'อังคาร' },
  { id: 3, label: 'พุธ' },
  { id: 4, label: 'พฤหัสบดี' },
  { id: 5, label: 'ศุกร์' }
]

const timetableColumns = [
  { period: 1, timeLabel: '8.30 น.-9.30 น.' },
  { period: 2, timeLabel: '9.31 น.-10.30 น.' },
  { period: 3, timeLabel: '10.31 น.-11.30 น.' },
  { period: 4, timeLabel: '11.31 น.-12.30 น.', isLunch: true },
  { period: 5, timeLabel: '12.30 น.-13.30 น.' },
  { period: 6, timeLabel: '13.31 น.-14.30 น.' },
  { period: 7, timeLabel: '14.31 น.-15.30 น.' }
]

function getSlot(dayId, periodNo) {
  return schedules.value.find(
    (s) => Number(s.day_of_week) === dayId && Number(s.period_no) === periodNo
  ) || null
}

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3000)
}

function formatTime(t) {
  return String(t || '').slice(0, 5)
}

function getClientDayAndTime() {
  const now = new Date()
  const jsDay = now.getDay()
  const day = jsDay === 0 ? 7 : jsDay
  const pad = (n) => String(n).padStart(2, '0')
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  return { day, time }
}

async function fetchData() {
  loading.value = true
  try {
    const { day, time } = getClientDayAndTime()
    if (viewMode.value === 'mine') {
      const [myRes] = await Promise.all([
        http.get('/schedules/my')
      ])
      schedules.value = myRes.data
      const todaySlots = myRes.data.filter((s) => Number(s.day_of_week) === day)
      const currentSlot = todaySlots.find((s) => s.start_time <= time && time <= s.end_time) || null
      const nextSlot = todaySlots.find((s) => s.start_time > time) || null
      currentInfo.value = { currentSlot, nextSlot, todaySlots }
      const roomId = scheduleClassroomId.value || classroomStore.selectedClassroomId
      if (roomId) {
        const subRes = await http.get('/subjects', { params: { classroom_id: roomId } })
        subjects.value = subRes.data
      }
      return
    }

    const roomId = scheduleClassroomId.value || classroomStore.selectedClassroomId
    if (!roomId) return
    const [schedRes, subRes, curRes] = await Promise.all([
      http.get('/schedules', { params: { classroom_id: roomId } }),
      http.get('/subjects', { params: { classroom_id: roomId } }),
      http.get('/schedules/current', { params: { classroom_id: roomId, day, time } })
    ])
    schedules.value = schedRes.data
    subjects.value = subRes.data
    currentInfo.value = curRes.data
  } finally {
    loading.value = false
  }
}

function applyPreset(p) {
  form.value.period_no = p.period
  form.value.start_time = p.start
  form.value.end_time = p.end
}

function openAddModal(dayId = 1, periodNo = null) {
  editingId.value = null
  const existingForDay = schedulesByDay.value[dayId] || []
  const nextPeriod = periodNo || (existingForDay.length + 1)
  const preset = periodPresets.find((p) => p.period === nextPeriod) || periodPresets[0]
  form.value = {
    day_of_week: dayId,
    period_no: nextPeriod,
    start_time: preset.start,
    end_time: preset.end,
    subject_id: subjects.value[0]?.id || '',
    room_label: ''
  }
  showModal.value = true
}

function openEditModal(slot) {
  editingId.value = slot.id
  form.value = {
    day_of_week: Number(slot.day_of_week),
    period_no: Number(slot.period_no),
    start_time: formatTime(slot.start_time),
    end_time: formatTime(slot.end_time),
    subject_id: slot.subject_id,
    room_label: slot.room_label || ''
  }
  showModal.value = true
}

async function handleSaveSlot() {
  const roomId = scheduleClassroomId.value || classroomStore.selectedClassroomId
  if (!roomId) return
  try {
    const payload = {
      ...form.value,
      classroom_id: roomId
    }
    if (editingId.value) {
      await http.put(`/schedules/${editingId.value}`, payload)
      showToast('อัปเดตคาบเรียนเรียบร้อยแล้ว')
    } else {
      await http.post('/schedules', payload)
      showToast('เพิ่มคาบเรียนลงตารางเรียบร้อยแล้ว')
    }
    showModal.value = false
    await fetchData()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกคาบเรียนได้')
  }
}

async function handleDeleteSlot(slot) {
  if (!confirm(`ต้องการลบคาบเรียน "${slot.subject_code} ${slot.subject_name}" (${formatTime(slot.start_time)}-${formatTime(slot.end_time)}) ใช่หรือไม่?`)) return
  try {
    await http.delete(`/schedules/${slot.id}`)
    await fetchData()
    showToast('ลบคาบเรียนเรียบร้อยแล้ว')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถลบคาบเรียนได้')
  }
}

function goCheckAttendance(slot) {
  const roomId = slot.classroom_id || scheduleClassroomId.value || classroomStore.selectedClassroomId
  router.push({
    path: '/attendance',
    query: {
      classroom_id: roomId,
      subject_id: slot.subject_id
    }
  })
}

function handlePrint() {
  const existing = document.getElementById('schedule-print-page')
  if (existing) existing.remove()
  const styleEl = document.createElement('style')
  styleEl.id = 'schedule-print-page'
  styleEl.textContent = '@page { size: A4 landscape; margin: 0; }'
  document.head.appendChild(styleEl)

  const cleanup = () => {
    styleEl.remove()
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  window.print()
}

watch([scheduleClassroomId, viewMode], fetchData)

onMounted(async () => {
  await classroomStore.fetchGradeClassrooms()
  if (classroomStore.selectedClassroomId) {
    scheduleClassroomId.value = classroomStore.selectedClassroomId
  } else if (availableClassrooms.value.length > 0) {
    scheduleClassroomId.value = availableClassrooms.value[0].id
  }
  fetchData()
})
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800 flex items-center gap-2.5">
          <CalendarDays class="w-6 h-6 text-indigo-600" />
          <span>
            {{ viewMode === 'mine' ? 'ตารางสอนของฉัน' : 'ตารางเรียน' }}
            <span v-if="viewMode === 'all' && activeClassroom" class="text-indigo-600">
              ({{ activeClassroom.grade_level }}/{{ activeClassroom.room_number }})
            </span>
          </span>
        </h2>
        <p class="text-sm text-slate-500 mt-1">
          {{ viewMode === 'mine' ? 'แสดงเฉพาะคาบเรียนที่คุณครูเป็นผู้สอน (กด "ดูทั้งหมด" เพื่อดูตารางรวมทั้งห้อง)' : 'กำหนดคาบเรียนแต่ละวัน เพื่อให้หน้าเช็คชื่อเลือกรายวิชาที่กำลังสอนอยู่ให้อัตโนมัติ' }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 self-start">
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            @click="viewMode = 'mine'"
            class="px-3.5 py-2 rounded-lg text-xs font-semibold transition-all"
            :class="viewMode === 'mine' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'"
          >
            เฉพาะของฉัน
          </button>
          <button
            type="button"
            @click="viewMode = 'all'"
            class="px-3.5 py-2 rounded-lg text-xs font-semibold transition-all"
            :class="viewMode === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'"
          >
            ดูทั้งหมด
          </button>
        </div>
        <button
          type="button"
          @click="handlePrint"
          class="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2 shadow-xs"
        >
          <Printer class="w-4 h-4 text-indigo-600" />
          <span>พิมพ์ตารางเรียน</span>
        </button>
        <button
          @click="openAddModal(1)"
          :disabled="!scheduleClassroomId && !classroomStore.selectedClassroomId"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center gap-2 shadow-sm"
        >
          <PlusCircle class="w-4 h-4" />
          <span>เพิ่มคาบเรียน</span>
        </button>
      </div>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2"
    >
      <CheckCircle2 class="w-5 h-5 text-emerald-600 shrink-0" />
      <span>{{ toastMsg }}</span>
    </div>

    <!-- Classroom Switcher (shown in "ดูทั้งหมด" mode) -->
    <div v-if="viewMode === 'all' && availableClassrooms.length > 0" class="no-print flex flex-wrap items-center gap-2">
      <span class="text-xs font-semibold text-slate-500 mr-1">ห้องเรียน:</span>
      <button
        v-for="room in availableClassrooms"
        :key="room.id"
        type="button"
        @click="scheduleClassroomId = room.id"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
        :class="scheduleClassroomId === room.id
          ? 'bg-indigo-600 text-white border-indigo-600'
          : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'"
      >
        {{ room.grade_level }}/{{ room.room_number }}
      </button>
    </div>

    <!-- Current / Next Period Live Banner -->
    <div
      v-if="currentInfo.currentSlot || currentInfo.nextSlot"
      class="no-print bg-white rounded-2xl border border-indigo-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-4"
    >
      <div v-if="currentInfo.currentSlot" class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <Clock class="w-5 h-5" />
        </div>
        <div>
          <p class="text-xs font-semibold text-indigo-600">
            กำลังสอนตอนนี้ • คาบที่ {{ currentInfo.currentSlot.period_no }} ({{ formatTime(currentInfo.currentSlot.start_time) }} - {{ formatTime(currentInfo.currentSlot.end_time) }})
          </p>
          <p class="text-base font-bold text-slate-800">
            {{ currentInfo.currentSlot.subject_code }} {{ currentInfo.currentSlot.subject_name }}
            <span v-if="currentInfo.currentSlot.teacher_name" class="text-xs font-normal text-slate-500">
              • ครูประจำวิชา: {{ currentInfo.currentSlot.teacher_name }}
            </span>
          </p>
        </div>
      </div>

      <div v-else-if="currentInfo.nextSlot" class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
          <Clock class="w-5 h-5" />
        </div>
        <div>
          <p class="text-xs font-semibold text-amber-700">
            คาบถัดไปวันนี้ • คาบที่ {{ currentInfo.nextSlot.period_no }} ({{ formatTime(currentInfo.nextSlot.start_time) }} - {{ formatTime(currentInfo.nextSlot.end_time) }})
          </p>
          <p class="text-base font-bold text-slate-800">
            {{ currentInfo.nextSlot.subject_code }} {{ currentInfo.nextSlot.subject_name }}
          </p>
        </div>
      </div>

      <button
        v-if="currentInfo.currentSlot"
        type="button"
        @click="goCheckAttendance(currentInfo.currentSlot)"
        class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-xs"
      >
        <CalendarCheck class="w-4 h-4" />
        <span>เช็คชื่อวิชานี้ทันที</span>
      </button>
    </div>

    <!-- Official Timetable Grid -->
    <div v-if="loading" class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
      กำลังโหลดตารางเรียน...
    </div>

    <div v-else class="schedule-print-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto p-4 sm:p-5 print:border-none print:shadow-none print:p-[8mm] print:overflow-visible">
      <div class="text-center mb-3 print:mb-4 space-y-1 print:font-sarabun">
        <p class="hidden print:block text-[17px] font-semibold text-black leading-snug">
          {{ schoolStore.schoolName }} {{ schoolStore.schoolSubtitle }}
        </p>
        <p class="font-bold text-slate-800 text-base print:text-[16px] print:font-semibold print:text-black leading-snug">
          <template v-if="viewMode === 'mine'">
            <span>ตารางสอนของ {{ auth.teacher?.full_name || 'คุณครู' }} ภาคเรียนที่ 1 ปีการศึกษา {{ activeClassroom?.academic_year || 2569 }}</span>
            <span class="inline-block ml-6">จำนวน {{ schedules.length }} ชั่วโมง/สัปดาห์</span>
          </template>
          <template v-else>
            <template v-if="activeClassroom">
              <span>ตารางเรียน ชั้น {{ activeClassroom.grade_level }}/{{ activeClassroom.room_number }} ภาคเรียนที่ 1 ปีการศึกษา {{ activeClassroom.academic_year || 2569 }}</span>
              <span class="inline-block ml-6">จำนวน {{ schedules.length }} ชั่วโมง/สัปดาห์</span>
            </template>
            <template v-else>ตารางเรียน</template>
          </template>
        </p>
        <p v-if="viewMode === 'all' && activeClassroom?.teacher_name" class="text-xs text-slate-500 mt-0.5 print:text-[16px] print:font-semibold print:text-black">
          ครูประจำชั้น: {{ activeClassroom.teacher_name }}
        </p>
      </div>

      <table class="w-full min-w-[820px] print:min-w-0 border-collapse border border-slate-400 text-center text-xs print:text-[11px]">
        <thead>
          <tr class="bg-slate-50 text-slate-800">
            <th rowspan="3" class="border border-slate-400 px-3 py-2 w-24 font-bold text-sm">วัน</th>
            <th colspan="7" class="border border-slate-400 px-2 py-1.5 font-bold text-sm">ชั่วโมงที่</th>
          </tr>
          <tr class="bg-slate-50 text-slate-800">
            <th
              v-for="col in timetableColumns"
              :key="'p-' + col.period"
              class="border border-slate-400 px-2 py-1 font-bold"
            >
              {{ col.period }}
            </th>
          </tr>
          <tr class="bg-slate-50/70 text-slate-600">
            <th
              v-for="col in timetableColumns"
              :key="'t-' + col.period"
              class="border border-slate-400 px-1.5 py-1 font-medium text-[11px] whitespace-nowrap"
            >
              {{ col.timeLabel }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(day, dayIdx) in timetableDays" :key="day.id">
            <td class="border border-slate-400 px-3 py-4 print:py-2 font-bold text-sm print:text-xs text-slate-800 bg-slate-50/60">
              {{ day.label }}
            </td>

            <template v-for="col in timetableColumns" :key="`${day.id}-${col.period}`">
              <!-- Lunch Break (Merged vertically across all 5 days) -->
              <td
                v-if="col.isLunch && dayIdx === 0"
                :rowspan="timetableDays.length"
                class="border border-slate-400 bg-slate-50/40 text-slate-700 font-semibold w-14 align-middle"
              >
                <div class="flex items-center justify-center h-full py-4">
                  <span class="[writing-mode:vertical-rl] rotate-180 tracking-wide text-xs">
                    พักรับประทานอาหารกลางวัน
                  </span>
                </div>
              </td>

              <!-- Regular Period Cell -->
              <td
                v-else-if="!col.isLunch"
                class="border border-slate-400 p-2 print:p-1 align-middle h-24 print:h-[68px] w-[13%] relative group transition-colors"
                :class="currentInfo.currentSlot && getSlot(day.id, col.period)?.id === currentInfo.currentSlot.id
                  ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-500 print:bg-transparent print:ring-0'
                  : 'hover:bg-slate-50/80'"
              >
                <template v-if="getSlot(day.id, col.period)">
                  <div class="space-y-0.5 leading-snug">
                    <p class="font-bold text-slate-800 text-xs line-clamp-2">
                      {{ getSlot(day.id, col.period).subject_name }}
                    </p>
                    <p class="font-semibold text-indigo-700 text-[11px]">
                      {{ getSlot(day.id, col.period).subject_code }}
                    </p>
                    <p class="text-[11px] text-slate-500 truncate">
                      <template v-if="viewMode === 'mine'">
                        {{ getSlot(day.id, col.period).grade_level }}/{{ getSlot(day.id, col.period).room_number }}
                      </template>
                      <template v-else>
                        {{ getSlot(day.id, col.period).teacher_name || '-' }}
                      </template>
                    </p>
                  </div>

                  <!-- Hover Action Bar -->
                  <div class="no-print mt-1.5 flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      @click="goCheckAttendance(getSlot(day.id, col.period))"
                      class="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-semibold"
                      title="เช็คชื่อวิชานี้"
                    >
                      เช็คชื่อ
                    </button>
                    <button
                      type="button"
                      @click="openEditModal(getSlot(day.id, col.period))"
                      class="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                      title="แก้ไข"
                    >
                      <Pencil class="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteSlot(getSlot(day.id, col.period))"
                      class="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="ลบ"
                    >
                      <Trash2 class="w-3 h-3" />
                    </button>
                  </div>
                </template>

                <!-- Empty Cell: Quick Add -->
                <button
                  v-else
                  type="button"
                  @click="openAddModal(day.id, col.period)"
                  class="no-print w-full h-full flex items-center justify-center text-slate-300 hover:text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity"
                  :title="`เพิ่มคาบที่ ${col.period} วัน${day.label}`"
                >
                  <PlusCircle class="w-5 h-5" />
                </button>
              </td>
            </template>
          </tr>
        </tbody>
      </table>

      <!-- Print Signature Footer -->
      <div class="hidden print:grid grid-cols-2 gap-10 mt-7 break-inside-avoid text-center print:font-sarabun text-[16px] leading-snug text-black">
        <div>
          <p>ลงชื่อ..........................................................หัวหน้าวิชาการสายชั้น</p>
        </div>
        <div>
          <p>ลงชื่อ..........................................................ผู้อำนวยการโรงเรียน</p>
          <p v-if="schoolStore.directorName" class="mt-1">({{ schoolStore.directorName }})</p>
        </div>
      </div>
    </div>

    <!-- Modal: Add / Edit Schedule Slot -->
    <div v-if="showModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
        <div class="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3 class="text-lg font-bold text-slate-800">
            {{ editingId ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียนลงตาราง' }}
          </h3>
          <button type="button" @click="showModal = false" class="p-1 rounded-lg text-slate-400 hover:text-slate-600">
            <X class="w-5 h-5" />
          </button>
        </div>

        <form @submit.prevent="handleSaveSlot" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">วัน</label>
              <select v-model.number="form.day_of_week" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option v-for="d in dayOptions" :key="d.id" :value="d.id">{{ d.label }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">คาบที่</label>
              <input
                v-model.number="form.period_no"
                type="number"
                min="1"
                max="12"
                required
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <!-- Quick Period Presets -->
          <div>
            <p class="text-[11px] font-medium text-slate-400 mb-1.5">เลือกช่วงเวลาด่วน:</p>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="p in periodPresets"
                :key="p.period"
                type="button"
                @click="applyPreset(p)"
                class="px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors"
                :class="form.start_time === p.start && form.end_time === p.end
                  ? 'bg-indigo-50 border-indigo-400 text-indigo-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'"
              >
                คาบ {{ p.period }} ({{ p.start }}-{{ p.end }})
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">เวลาเริ่ม</label>
              <input v-model="form.start_time" type="time" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">เวลาสิ้นสุด</label>
              <input v-model="form.end_time" type="time" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">รายวิชา</label>
            <select v-model="form.subject_id" required class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
              <option value="" disabled>-- เลือกรายวิชา --</option>
              <option v-for="sub in subjects" :key="sub.id" :value="sub.id">
                {{ sub.subject_code }} {{ sub.subject_name }}{{ sub.teacher_name ? ` (${sub.teacher_name})` : '' }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ห้องเรียน / หมายเหตุ (ถ้ามี)</label>
            <input
              v-model="form.room_label"
              type="text"
              placeholder="เช่น ห้อง ป.4/1 หรือ ห้องคอมพิวเตอร์"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              @click="showModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              {{ editingId ? 'บันทึกการแก้ไข' : 'เพิ่มคาบเรียน' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
