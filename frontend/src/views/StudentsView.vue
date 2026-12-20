<script setup>
import { ref, watch, onMounted } from 'vue'
import * as XLSX from 'xlsx'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import { useAuthStore } from '../stores/auth'
import { UserPlus, PlusCircle, Pencil, Trash2, Phone, Users, List, X, Upload, Download, FileSpreadsheet, Camera } from 'lucide-vue-next'

const classroomStore = useClassroomStore()
const auth = useAuthStore()

const students = ref([])
const teachersList = ref([])
const loading = ref(false)
const toastMsg = ref('')

// Classroom Modal
const showRoomListModal = ref(false)
const showRoomModal = ref(false)
const editingRoomId = ref(null)
const roomForm = ref({
  grade_level: 'ป.1',
  room_number: '1',
  academic_year: 2569,
  homeroom_teacher_ids: []
})

// Student Modal
const showStudentModal = ref(false)
const editingStudentId = ref(null)

// Import Students Modal
const showImportModal = ref(false)
const importRows = ref([])
const importFileName = ref('')
const importing = ref(false)
const studentForm = ref({
  student_code: '',
  student_number: 1,
  prefix: 'ด.ช.',
  first_name: '',
  last_name: '',
  guardian_phone: '',
  photo_data: null
})

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3000)
}

async function fetchStudents() {
  if (!classroomStore.selectedClassroomId) {
    students.value = []
    return
  }
  loading.value = true
  try {
    const { data } = await http.get('/students', {
      params: { classroom_id: classroomStore.selectedClassroomId }
    })
    students.value = data
  } finally {
    loading.value = false
  }
}

async function fetchTeachersList() {
  try {
    const { data } = await http.get('/teachers')
    teachersList.value = data.filter((t) => Number(t.is_active) === 1)
  } catch {
    teachersList.value = []
  }
}

async function handleChangeHomeroomTeacher(teacherId) {
  if (!classroomStore.selectedClassroomId) return
  try {
    await http.put(`/classrooms/${classroomStore.selectedClassroomId}`, {
      homeroom_teacher_id: teacherId || null
    })
    await classroomStore.fetchClassrooms()
    showToast('อัปเดตครูประจำชั้นเรียบร้อยแล้ว')
  } catch {
    alert('ไม่สามารถอัปเดตครูประจำชั้นได้')
  }
}

watch(() => classroomStore.selectedClassroomId, fetchStudents)
onMounted(() => {
  fetchStudents()
  fetchTeachersList()
})

function openAddRoom() {
  editingRoomId.value = null
  roomForm.value = {
    grade_level: 'ป.1',
    room_number: '1',
    academic_year: 2569,
    homeroom_teacher_ids: []
  }
  showRoomModal.value = true
}

function openEditRoom(room) {
  if (!room) return
  editingRoomId.value = room.id
  const ids = Array.isArray(room.homeroom_teacher_ids) && room.homeroom_teacher_ids.length > 0
    ? [...room.homeroom_teacher_ids]
    : (room.homeroom_teacher_id ? [Number(room.homeroom_teacher_id)] : [])
  roomForm.value = {
    grade_level: room.grade_level,
    room_number: room.room_number,
    academic_year: room.academic_year || 2569,
    homeroom_teacher_ids: ids
  }
  showRoomModal.value = true
}

async function handleSaveClassroom() {
  try {
    const payload = {
      ...roomForm.value,
      homeroom_teacher_ids: roomForm.value.homeroom_teacher_ids
    }
    if (editingRoomId.value) {
      await http.put(`/classrooms/${editingRoomId.value}`, payload)
      showRoomModal.value = false
      await classroomStore.fetchClassrooms()
      showToast('อัปเดตข้อมูลห้องเรียนเรียบร้อยแล้ว')
    } else {
      const { data } = await http.post('/classrooms', payload)
      showRoomModal.value = false
      await classroomStore.fetchClassrooms()
      classroomStore.selectClassroom(data.id)
      showToast('สร้างห้องเรียนใหม่เรียบร้อยแล้ว')
    }
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกข้อมูลห้องเรียนได้')
  }
}

async function handleDeleteClassroom(room) {
  if (!room) return
  if (!confirm(`ยืนยันลบห้องเรียน ชั้น ${room.grade_level}/${room.room_number}?\n(ข้อมูลนักเรียนและคะแนนในห้องนี้จะถูกลบด้วย)`)) {
    return
  }
  try {
    await http.delete(`/classrooms/${room.id}`)
    await classroomStore.fetchClassrooms()
    if (classroomStore.selectedClassroomId === room.id) {
      const first = classroomStore.classrooms[0]
      classroomStore.selectClassroom(first ? first.id : 0)
    }
    await fetchStudents()
    showToast(`ลบห้องเรียน ชั้น ${room.grade_level}/${room.room_number} เรียบร้อยแล้ว`)
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถลบห้องเรียนได้')
  }
}

function openAddStudent() {
  editingStudentId.value = null
  const nextNo = students.value.length > 0
    ? Math.max(...students.value.map((s) => Number(s.student_number))) + 1
    : 1
  studentForm.value = {
    student_code: `69${classroomStore.selectedClassroomId}${String(nextNo).padStart(2, '0')}`,
    student_number: nextNo,
    prefix: 'ด.ช.',
    first_name: '',
    last_name: '',
    guardian_phone: '',
    photo_data: null
  }
  showStudentModal.value = true
}

function openEditStudent(stu) {
  editingStudentId.value = stu.id
  studentForm.value = {
    student_code: stu.student_code,
    student_number: stu.student_number,
    prefix: stu.prefix,
    first_name: stu.first_name,
    last_name: stu.last_name,
    guardian_phone: stu.guardian_phone || '',
    photo_data: stu.photo_data || null
  }
  showStudentModal.value = true
}

function handleStudentPhotoUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return
  if (!file.type.startsWith('image/')) {
    alert('กรุณาเลือกไฟล์รูปภาพ (PNG, JPG, WEBP)')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      const maxDim = 320
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, width, height)
      studentForm.value.photo_data = canvas.toDataURL('image/jpeg', 0.85)
    }
    img.src = reader.result
  }
  reader.readAsDataURL(file)
}

async function handleSaveStudent() {
  try {
    const payload = {
      ...studentForm.value,
      classroom_id: classroomStore.selectedClassroomId
    }
    if (editingStudentId.value) {
      await http.put(`/students/${editingStudentId.value}`, payload)
      showToast('อัปเดตข้อมูลนักเรียนเรียบร้อยแล้ว')
    } else {
      await http.post('/students', payload)
      showToast('เพิ่มนักเรียนเข้าห้องเรียนเรียบร้อยแล้ว')
    }
    showStudentModal.value = false
    await fetchStudents()
    await classroomStore.fetchClassrooms()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกข้อมูลนักเรียนได้')
  }
}

async function handleDeleteStudent(stu) {
  if (!confirm(`ต้องการลบรายชื่อ "${stu.prefix}${stu.first_name} ${stu.last_name}" ใช่หรือไม่?`)) return
  try {
    await http.delete(`/students/${stu.id}`)
    showToast('ลบรายชื่อนักเรียนแล้ว')
    await fetchStudents()
    await classroomStore.fetchClassrooms()
  } catch (err) {
    alert('ไม่สามารถลบข้อมูลได้')
  }
}

function openImportModal() {
  importRows.value = []
  importFileName.value = ''
  showImportModal.value = true
}

function downloadImportTemplate() {
  const room = classroomStore.selectedClassroom
  const prefixCode = room ? `69${room.id}` : '691'
  const sample = [
    { 'เลขที่': 1, 'รหัสนักเรียน': `${prefixCode}01`, 'คำนำหน้า': 'ด.ช.', 'ชื่อ': 'สมชาย', 'นามสกุล': 'ใจดี', 'เบอร์โทรผู้ปกครอง': '081-234-5678' },
    { 'เลขที่': 2, 'รหัสนักเรียน': `${prefixCode}02`, 'คำนำหน้า': 'ด.ญ.', 'ชื่อ': 'สมหญิง', 'นามสกุล': 'รักเรียน', 'เบอร์โทรผู้ปกครอง': '089-876-5432' }
  ]
  const ws = XLSX.utils.json_to_sheet(sample)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'รายชื่อนักเรียน')
  const fileLabel = room ? `${room.grade_level}-${room.room_number}` : 'template'
  XLSX.writeFile(wb, `ตัวอย่างนำเข้านักเรียน_${fileLabel}.xlsx`)
}

function normalizeImportedRow(raw, idx) {
  const pick = (...keys) => {
    for (const k of keys) {
      if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== '') {
        return String(raw[k]).trim()
      }
    }
    return ''
  }

  let prefix = pick('คำนำหน้า', 'prefix', 'title') || 'ด.ช.'
  let firstName = pick('ชื่อ', 'first_name', 'ชื่อจริง')
  let lastName = pick('นามสกุล', 'last_name', 'สกุล')

  if (!firstName || !lastName) {
    const full = pick('ชื่อ-นามสกุล', 'ชื่อ - นามสกุล', 'full_name', 'name')
    if (full) {
      let rest = full
      for (const p of ['ด.ช.', 'ด.ญ.', 'เด็กชาย', 'เด็กหญิง', 'นาย', 'นางสาว']) {
        if (rest.startsWith(p)) {
          prefix = p === 'เด็กชาย' ? 'ด.ช.' : p === 'เด็กหญิง' ? 'ด.ญ.' : p
          rest = rest.slice(p.length).trim()
          break
        }
      }
      const parts = rest.split(/\s+/)
      if (!firstName) firstName = parts[0] || ''
      if (!lastName) lastName = parts.slice(1).join(' ') || ''
    }
  }

  const nextNo = students.value.length > 0
    ? Math.max(...students.value.map((s) => Number(s.student_number))) + idx + 1
    : idx + 1

  return {
    student_number: Number(pick('เลขที่', 'student_number', 'no')) || nextNo,
    student_code: pick('รหัสนักเรียน', 'รหัสประจำตัว', 'student_code', 'code', 'id'),
    prefix,
    first_name: firstName,
    last_name: lastName,
    guardian_phone: pick('เบอร์โทรผู้ปกครอง', 'เบอร์โทร', 'โทร', 'guardian_phone', 'phone')
  }
}

function handleImportFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  importFileName.value = file.name

  const reader = new FileReader()
  reader.onload = (e) => {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array' })
      const firstSheet = wb.SheetNames[0]
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' })
      importRows.value = rawRows.map((row, idx) => normalizeImportedRow(row, idx))
    } catch {
      alert('ไม่สามารถอ่านไฟล์ได้ กรุณาใช้ไฟล์ .xlsx, .xls หรือ .csv')
      importRows.value = []
    }
  }
  reader.readAsArrayBuffer(file)
}

async function handleConfirmImport() {
  if (!classroomStore.selectedClassroomId || importRows.value.length === 0) return
  importing.value = true
  try {
    const { data } = await http.post('/students/import', {
      classroom_id: classroomStore.selectedClassroomId,
      students: importRows.value
    })
    showImportModal.value = false
    await fetchStudents()
    await classroomStore.fetchClassrooms()
    showToast(data.message || `นำเข้ารายชื่อนักเรียนสำเร็จ ${data.insertedCount} คน`)
    if (data.skippedCount > 0 && Array.isArray(data.skipped)) {
      const detail = data.skipped.slice(0, 5).map((s) => `แถว ${s.row} (${s.student_code}): ${s.reason}`).join('\n')
      alert(`นำเข้าสำเร็จ ${data.insertedCount} คน\nข้าม ${data.skippedCount} รายการ:\n${detail}`)
    }
  } catch (err) {
    alert(err.response?.data?.message || 'นำเข้ารายชื่อนักเรียนไม่สำเร็จ')
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800">จัดการห้องเรียนและรายชื่อนักเรียน</h2>
        <p class="text-sm text-slate-500">
          เพิ่มห้องเรียน ป.1 – ป.6 และจัดการข้อมูลนักเรียนในห้องที่ดูแล
        </p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <button
          v-if="auth.isAdmin"
          @click="showRoomListModal = true"
          class="px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-sm flex items-center gap-2"
        >
          <List class="w-4 h-4" />
          <span>ชั้นเรียน ({{ classroomStore.classrooms.length }})</span>
        </button>
        <button
          v-if="auth.isAdmin"
          @click="openAddRoom"
          class="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2"
        >
          <PlusCircle class="w-4 h-4 text-indigo-600" />
          <span>เพิ่มห้องเรียนใหม่</span>
        </button>
        <button
          @click="openImportModal"
          :disabled="!classroomStore.selectedClassroomId"
          class="px-4 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-700 font-semibold text-sm flex items-center gap-2"
        >
          <Upload class="w-4 h-4" />
          <span>นำเข้ารายชื่อ</span>
        </button>
        <button
          @click="openAddStudent"
          :disabled="!classroomStore.selectedClassroomId"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center gap-2 shadow-sm"
        >
          <UserPlus class="w-4 h-4" />
          <span>เพิ่มนักเรียน</span>
        </button>
      </div>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
    >
      {{ toastMsg }}
    </div>

    <!-- Classroom Chips -->
    <div class="flex flex-wrap gap-2">
      <button
        v-for="room in classroomStore.classrooms"
        :key="room.id"
        @click="classroomStore.selectClassroom(room.id)"
        class="px-4 py-2 rounded-xl text-sm font-semibold border transition-all flex items-center gap-2"
        :class="room.id === classroomStore.selectedClassroomId
          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'"
      >
        <span>ชั้น {{ room.grade_level }}/{{ room.room_number }}</span>
        <span
          class="text-xs px-2 py-0.5 rounded-full"
          :class="room.id === classroomStore.selectedClassroomId ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'"
        >
          {{ room.student_count }} คน
        </span>
      </button>
    </div>

    <!-- Student Table -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div class="p-4 md:px-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <Users class="w-5 h-5 text-indigo-600" />
          <h3 class="font-bold text-slate-800">
            รายชื่อนักเรียน ชั้น {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
            ({{ students.length }} คน)
          </h3>
        </div>
        <div v-if="classroomStore.selectedClassroom" class="flex flex-wrap items-center gap-2 text-xs">
          <span class="text-slate-500 font-medium">ครูประจำชั้น:</span>
          <span class="font-semibold text-slate-800">
            {{ classroomStore.selectedClassroom.teacher_name || 'ยังไม่ระบุ' }}
          </span>
          <button
            v-if="auth.isAdmin"
            type="button"
            @click="openEditRoom(classroomStore.selectedClassroom)"
            class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-indigo-600 font-semibold inline-flex items-center gap-1"
          >
            <Pencil class="w-3 h-3" />
            <span>แก้ไขครูประจำชั้น</span>
          </button>
        </div>
      </div>

      <div v-if="loading" class="p-8 text-center text-slate-500 text-sm">กำลังโหลดรายชื่อ...</div>
      <div v-else-if="students.length === 0" class="p-10 text-center text-slate-500 text-sm">
        ยังไม่มีรายชื่อนักเรียนในห้องนี้ กดปุ่ม "เพิ่มนักเรียน" ด้านบนได้เลยครับ
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th class="py-3 px-4 w-20 text-center">เลขที่</th>
              <th class="py-3 px-4 w-32">รหัสนักเรียน</th>
              <th class="py-3 px-4">ชื่อ - นามสกุล</th>
              <th class="py-3 px-4">เบอร์โทรผู้ปกครอง</th>
              <th class="py-3 px-4 w-28 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="stu in students" :key="stu.id" class="hover:bg-slate-50/80">
              <td class="py-3 px-4 text-center font-bold text-slate-700">{{ stu.student_number }}</td>
              <td class="py-3 px-4 font-mono text-slate-600">{{ stu.student_code }}</td>
              <td class="py-3 px-4 font-medium text-slate-800">
                <div class="flex items-center gap-3">
                  <img
                    v-if="stu.photo_data"
                    :src="stu.photo_data"
                    :alt="stu.first_name"
                    class="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <div
                    v-else
                    class="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center text-xs font-bold shrink-0"
                  >
                    {{ (stu.first_name || '?').slice(0, 1) }}
                  </div>
                  <span>{{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}</span>
                </div>
              </td>
              <td class="py-3 px-4 text-slate-600">
                <span v-if="stu.guardian_phone" class="inline-flex items-center gap-1.5">
                  <Phone class="w-3.5 h-3.5 text-slate-400" />
                  {{ stu.guardian_phone }}
                </span>
                <span v-else class="text-slate-400">-</span>
              </td>
              <td class="py-3 px-4">
                <div class="flex items-center justify-center gap-1.5">
                  <button
                    @click="openEditStudent(stu)"
                    class="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                    title="แก้ไข"
                  >
                    <Pencil class="w-4 h-4" />
                  </button>
                  <button
                    @click="handleDeleteStudent(stu)"
                    class="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                    title="ลบ"
                  >
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal: Classroom List -->
    <div v-if="showRoomListModal" class="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl max-h-[85vh] flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 class="text-lg font-bold text-slate-800">
              รายการชั้นเรียนทั้งหมด ({{ classroomStore.classrooms.length }} ห้อง)
            </h3>
            <p class="text-xs text-slate-500">เลือกดูรายชื่อ แก้ไข หรือลบห้องเรียนได้จากรายการนี้</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              @click="openAddRoom"
              class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PlusCircle class="w-3.5 h-3.5" />
              <span>เพิ่มห้องเรียนใหม่</span>
            </button>
            <button
              @click="showRoomListModal = false"
              class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              title="ปิด"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="overflow-y-auto mt-4">
          <div v-if="classroomStore.classrooms.length === 0" class="py-10 text-center text-sm text-slate-500">
            ยังไม่มีชั้นเรียน กดปุ่ม "เพิ่มห้องเรียนใหม่" ด้านบนได้เลยครับ
          </div>
          <table v-else class="w-full text-sm text-left">
            <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th class="py-2.5 px-3">ชั้นเรียน</th>
                <th class="py-2.5 px-3">ปีการศึกษา</th>
                <th class="py-2.5 px-3 text-center">นักเรียน</th>
                <th class="py-2.5 px-3">ครูประจำชั้น</th>
                <th class="py-2.5 px-3 text-center w-36">จัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="room in classroomStore.classrooms"
                :key="room.id"
                class="hover:bg-slate-50/80"
                :class="room.id === classroomStore.selectedClassroomId ? 'bg-indigo-50/50' : ''"
              >
                <td class="py-2.5 px-3 font-bold text-slate-800">
                  ชั้น {{ room.grade_level }}/{{ room.room_number }}
                </td>
                <td class="py-2.5 px-3 text-slate-600">{{ room.academic_year || 2569 }}</td>
                <td class="py-2.5 px-3 text-center">
                  <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                    {{ room.student_count }} คน
                  </span>
                </td>
                <td class="py-2.5 px-3 text-slate-600">
                  {{ room.teacher_name || room.homeroom_teacher_name || '-' }}
                </td>
                <td class="py-2.5 px-3">
                  <div class="flex items-center justify-center gap-1">
                    <button
                      @click="openEditRoom(room)"
                      class="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                      title="แก้ไขห้องเรียน"
                    >
                      <Pencil class="w-4 h-4" />
                    </button>
                    <button
                      @click="handleDeleteClassroom(room)"
                      class="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      title="ลบห้องเรียน"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal: Create / Edit Classroom -->
    <div v-if="showRoomModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
        <h3 class="text-lg font-bold text-slate-800 mb-4">
          {{ editingRoomId ? 'แก้ไขข้อมูลห้องเรียน' : 'เพิ่มห้องเรียนประถมศึกษา' }}
        </h3>
        <form @submit.prevent="handleSaveClassroom" class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">ระดับชั้น</label>
              <select v-model="roomForm.grade_level" class="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm">
                <option v-for="g in ['ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6']" :key="g" :value="g">
                  {{ g }}
                </option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">ห้องที่</label>
              <input
                v-model="roomForm.room_number"
                type="text"
                required
                placeholder="เช่น 1 หรือ 2"
                class="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ปีการศึกษา (พ.ศ.)</label>
            <input
              v-model.number="roomForm.academic_year"
              type="number"
              required
              class="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1.5">
              ครูประจำชั้น <span class="text-xs text-slate-400 font-normal">(เลือกได้มากกว่า 1 คน)</span>
            </label>
            <div class="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5 space-y-1.5 bg-slate-50/50">
              <p v-if="teachersList.length === 0" class="text-xs text-slate-400 text-center py-2">ไม่มีรายชื่อคุณครู</p>
              <label
                v-for="t in teachersList"
                :key="t.id"
                class="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-white cursor-pointer text-sm text-slate-700"
              >
                <input
                  type="checkbox"
                  :value="t.id"
                  v-model="roomForm.homeroom_teacher_ids"
                  class="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span class="font-medium">{{ t.full_name }}</span>
                <span class="text-xs text-slate-400">({{ t.position_title || 'ครูผู้สอน' }})</span>
              </label>
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              @click="showRoomModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              บันทึกห้องเรียน
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: Add / Edit Student -->
    <div v-if="showStudentModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
        <h3 class="text-lg font-bold text-slate-800 mb-4">
          {{ editingStudentId ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียนใหม่' }}
        </h3>
        <form @submit.prevent="handleSaveStudent" class="space-y-3.5">
          <!-- Student Photo Upload -->
          <div class="flex items-center gap-4 pb-1">
            <img
              v-if="studentForm.photo_data"
              :src="studentForm.photo_data"
              alt="รูปภาพนักเรียน"
              class="w-20 h-20 rounded-2xl object-cover border border-slate-200 bg-slate-50 shrink-0"
            />
            <div
              v-else
              class="w-20 h-20 rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center shrink-0"
            >
              <Camera class="w-7 h-7" />
            </div>
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <label class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload class="w-3.5 h-3.5 text-indigo-600" />
                  <span>อัพโหลดภาพนักเรียน</span>
                  <input type="file" accept="image/*" class="hidden" @change="handleStudentPhotoUpload" />
                </label>
                <button
                  v-if="studentForm.photo_data"
                  type="button"
                  @click="studentForm.photo_data = null"
                  class="px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium inline-flex items-center gap-1"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>ลบรูป</span>
                </button>
              </div>
              <p class="text-[11px] text-slate-400">รองรับไฟล์ PNG, JPG, WEBP (ปรับขนาดอัตโนมัติ)</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">เลขที่</label>
              <input
                v-model.number="studentForm.student_number"
                type="number"
                min="1"
                required
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">รหัสนักเรียน</label>
              <input
                v-model="studentForm.student_code"
                type="text"
                required
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">คำนำหน้า</label>
              <select v-model="studentForm.prefix" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option value="ด.ช.">ด.ช.</option>
                <option value="ด.ญ.">ด.ญ.</option>
              </select>
            </div>
            <div class="col-span-2">
              <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อจริง</label>
              <input
                v-model="studentForm.first_name"
                type="text"
                required
                placeholder="ชื่อ"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">นามสกุล</label>
            <input
              v-model="studentForm.last_name"
              type="text"
              required
              placeholder="นามสกุล"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">เบอร์โทรผู้ปกครอง (ถ้ามี)</label>
            <input
              v-model="studentForm.guardian_phone"
              type="text"
              placeholder="เช่น 081-234-5678"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div class="flex justify-end gap-2 pt-3">
            <button
              type="button"
              @click="showStudentModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              บันทึกข้อมูล
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: Import Students (Excel / CSV) -->
    <div v-if="showImportModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl max-h-[88vh] flex flex-col">
        <div class="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2">
              <FileSpreadsheet class="w-5 h-5 text-emerald-600" />
              <span>
                นำเข้ารายชื่อนักเรียน (ชั้น {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }})
              </span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">
              รองรับไฟล์ Excel (.xlsx, .xls) และ CSV ที่มีคอลัมน์: เลขที่, รหัสนักเรียน, คำนำหน้า, ชื่อ, นามสกุล, เบอร์โทรผู้ปกครอง
            </p>
          </div>
          <button
            type="button"
            @click="showImportModal = false"
            class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer shadow-xs">
            <Upload class="w-4 h-4" />
            <span>{{ importFileName ? `เปลี่ยนไฟล์ (${importFileName})` : 'เลือกไฟล์ Excel / CSV' }}</span>
            <input type="file" accept=".xlsx,.xls,.csv" class="hidden" @change="handleImportFile" />
          </label>

          <button
            type="button"
            @click="downloadImportTemplate"
            class="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download class="w-4 h-4 text-emerald-600" />
            <span>ดาวน์โหลดไฟล์ตัวอย่าง (.xlsx)</span>
          </button>
        </div>

        <div class="mt-4 flex-1 overflow-y-auto border border-slate-200 rounded-xl">
          <div v-if="importRows.length === 0" class="py-12 text-center text-sm text-slate-500">
            เลือกไฟล์ Excel หรือ CSV เพื่อดูตัวอย่างรายชื่อก่อนนำเข้า
          </div>
          <table v-else class="w-full text-xs text-left">
            <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 sticky top-0">
              <tr>
                <th class="py-2.5 px-3 text-center w-16">เลขที่</th>
                <th class="py-2.5 px-3 w-28">รหัสนักเรียน</th>
                <th class="py-2.5 px-3">คำนำหน้า</th>
                <th class="py-2.5 px-3">ชื่อ</th>
                <th class="py-2.5 px-3">นามสกุล</th>
                <th class="py-2.5 px-3">เบอร์โทรผู้ปกครอง</th>
                <th class="py-2.5 px-3 text-center">สถานะ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="(r, idx) in importRows" :key="idx" class="hover:bg-slate-50/70">
                <td class="py-2 px-3 text-center font-semibold">{{ r.student_number }}</td>
                <td class="py-2 px-3 font-mono">{{ r.student_code || '-' }}</td>
                <td class="py-2 px-3">{{ r.prefix }}</td>
                <td class="py-2 px-3 font-medium">{{ r.first_name || '-' }}</td>
                <td class="py-2 px-3 font-medium">{{ r.last_name || '-' }}</td>
                <td class="py-2 px-3">{{ r.guardian_phone || '-' }}</td>
                <td class="py-2 px-3 text-center">
                  <span
                    v-if="r.student_code && r.first_name && r.last_name"
                    class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold"
                  >
                    พร้อมนำเข้า
                  </span>
                  <span v-else class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-semibold">
                    ข้อมูลไม่ครบ
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-between gap-3 pt-4 mt-2 border-t border-slate-100">
          <span class="text-xs text-slate-500">
            พบทั้งหมด {{ importRows.length }} รายการ
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              @click="showImportModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              @click="handleConfirmImport"
              :disabled="importRows.length === 0 || importing"
              class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {{ importing ? 'กำลังนำเข้า...' : `ยืนยันนำเข้า (${importRows.length} คน)` }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
