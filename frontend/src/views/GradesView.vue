<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import * as XLSX from 'xlsx'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import { useAuthStore } from '../stores/auth'
import { getBasicSubjectsForGrade } from '../data/basicCurriculum'
import {
  PlusCircle,
  Columns,
  Save,
  Download,
  Trash2,
  CheckCircle2,
  BookOpenCheck,
  Printer,
  Sparkles,
  ChevronDown,
  Check,
  Pencil,
  List,
  Search,
  X
} from 'lucide-vue-next'

const classroomStore = useClassroomStore()
const auth = useAuthStore()

const subjects = ref([])
const teachers = ref([])
const gradeClassroomId = ref(0)
const selectedSubjectId = ref(0)
const showSubjectDropdown = ref(false)
const subjectDropdownRef = ref(null)
const subjectSearch = ref('')
const studentSearch = ref('')

const availableGradeClassrooms = computed(() =>
  classroomStore.gradeClassrooms.length > 0 ? classroomStore.gradeClassrooms : classroomStore.classrooms
)

const activeGradeClassroom = computed(() =>
  availableGradeClassrooms.value.find((c) => c.id === gradeClassroomId.value) || classroomStore.selectedClassroom || null
)

const selectedSubject = computed(() =>
  subjects.value.find((s) => s.id === selectedSubjectId.value) || null
)

const filteredSubjects = computed(() => {
  const q = subjectSearch.value.trim().toLowerCase()
  if (!q) return subjects.value
  return subjects.value.filter((s) =>
    `${s.subject_code || ''} ${s.subject_name || ''} ${s.teacher_name || ''}`.toLowerCase().includes(q)
  )
})
const gradebook = ref({
  subject: null,
  last_recorded_by: null,
  items: [],
  total_max_score: 0,
  students: []
})

const loading = ref(false)
const saving = ref(false)
const bulkAddingBasic = ref(false)
const toastMsg = ref('')

const basicCurriculumTemplates = computed(() =>
  getBasicSubjectsForGrade(activeGradeClassroom.value?.grade_level)
)

const existingSubjectCodes = computed(
  () => new Set(subjects.value.map((s) => String(s.subject_code || '').trim().toUpperCase()))
)

const missingBasicTemplates = computed(() =>
  basicCurriculumTemplates.value.filter(
    (tpl) => !existingSubjectCodes.value.has(tpl.subject_code.toUpperCase())
  )
)

// Modals
const showSubjectModal = ref(false)
const showSubjectListModal = ref(false)
const editingSubjectId = ref(null)
const subjectForm = ref({
  subject_code: '',
  subject_name: '',
  credit: 1.0,
  term: 0,
  teacher_id: auth.teacher?.id || '',
  create_default_items: true
})

const showColumnModal = ref(false)
const columnForm = ref({
  title: '',
  category: 'collect',
  max_score: 10
})

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3000)
}

function calcGradeFromPercent(totalScore, totalMax) {
  if (!totalMax || totalMax <= 0) return { pct: 0, grade: '-' }
  const pct = Math.round(((totalScore / totalMax) * 100) * 100) / 100
  const rounded = Math.round(pct)
  let grade = 0
  if (rounded >= 80) grade = 4
  else if (rounded >= 75) grade = 3.5
  else if (rounded >= 70) grade = 3
  else if (rounded >= 65) grade = 2.5
  else if (rounded >= 60) grade = 2
  else if (rounded >= 55) grade = 1.5
  else if (rounded >= 50) grade = 1
  else grade = 0
  return { pct, grade }
}

const totalMaxScore = computed(() =>
  gradebook.value.items.reduce((sum, i) => sum + Number(i.max_score || 0), 0)
)

const computedStudents = computed(() => {
  const maxTotal = totalMaxScore.value
  return gradebook.value.students.map((stu) => {
    let sum = 0
    for (const item of gradebook.value.items) {
      const val = stu.scores[item.id]
      if (val !== '' && val !== null && val !== undefined && !Number.isNaN(Number(val))) {
        sum += Number(val)
      }
    }
    sum = Math.round(sum * 100) / 100
    const { pct, grade } = calcGradeFromPercent(sum, maxTotal)
    return {
      ...stu,
      liveTotal: sum,
      livePct: pct,
      liveGrade: grade
    }
  })
})

const filteredStudents = computed(() => {
  const q = studentSearch.value.trim().toLowerCase()
  if (!q) return computedStudents.value
  return computedStudents.value.filter((stu) => {
    const fullName = `${stu.prefix || ''}${stu.first_name || ''} ${stu.last_name || ''}`.toLowerCase()
    const num = String(stu.student_number || '')
    return fullName.includes(q) || num.includes(q)
  })
})

const gradeDistribution = computed(() => {
  const dist = { '4': 0, '3.5': 0, '3': 0, '2.5': 0, '2': 0, '1.5': 0, '1': 0, '0': 0 }
  for (const s of computedStudents.value) {
    const key = String(s.liveGrade)
    if (dist[key] !== undefined) dist[key]++
  }
  return dist
})

function gradeBadgeCls(g) {
  if (g === 4 || g === 3.5) return 'bg-emerald-100 text-emerald-800'
  if (g === 3 || g === 2.5) return 'bg-sky-100 text-sky-800'
  if (g === 2 || g === 1.5 || g === 1) return 'bg-amber-100 text-amber-800'
  if (g === 0) return 'bg-rose-100 text-rose-800'
  return 'bg-slate-100 text-slate-600'
}

async function fetchSubjects() {
  const targetRoomId = gradeClassroomId.value || classroomStore.selectedClassroomId
  if (!targetRoomId) {
    subjects.value = []
    selectedSubjectId.value = 0
    return
  }
  const { data } = await http.get('/subjects', {
    params: { classroom_id: targetRoomId }
  })
  subjects.value = data
  if (data.length > 0) {
    const exists = data.some((s) => s.id === selectedSubjectId.value)
    if (!exists) {
      selectedSubjectId.value = data[0].id
    } else {
      await fetchGradebook()
    }
  } else {
    selectedSubjectId.value = 0
    gradebook.value = { subject: null, items: [], total_max_score: 0, students: [] }
  }
}

async function fetchGradebook() {
  if (!selectedSubjectId.value) return
  loading.value = true
  try {
    const { data } = await http.get(`/subjects/${selectedSubjectId.value}/gradebook`)
    gradebook.value = data
  } finally {
    loading.value = false
  }
}

async function fetchTeachers() {
  try {
    const { data } = await http.get('/teachers')
    teachers.value = data.filter((t) => t.is_active === 1 || t.approval_status === 'approved')
  } catch {
    teachers.value = []
  }
}

async function handleAssignSubjectTeacher(newTeacherId, targetSubjectId = selectedSubjectId.value) {
  if (!targetSubjectId) return
  try {
    const teacherIdVal = newTeacherId ? Number(newTeacherId) : null
    const { data } = await http.put(`/subjects/${targetSubjectId}`, {
      teacher_id: teacherIdVal
    })
    if (gradebook.value.subject && gradebook.value.subject.id === targetSubjectId) {
      gradebook.value.subject.teacher_id = data.teacher_id
      gradebook.value.subject.teacher_name = data.teacher_name
    }
    const targetSub = subjects.value.find((s) => s.id === targetSubjectId)
    if (targetSub) {
      targetSub.teacher_id = data.teacher_id
      targetSub.teacher_name = data.teacher_name
    }
    showToast(data.teacher_name ? `กำหนดครูประจำวิชาเป็น ${data.teacher_name} แล้ว` : 'ยกเลิกครูประจำวิชาแล้ว')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถเปลี่ยนครูประจำวิชาได้')
  }
}

async function handleDeleteSubject(sub) {
  if (!confirm(`ต้องการลบรายวิชา "${sub.subject_code} ${sub.subject_name}" และคะแนนทั้งหมดในวิชานี้ใช่หรือไม่?`)) return
  try {
    await http.delete(`/subjects/${sub.id}`)
    await fetchSubjects()
    showToast(`ลบรายวิชา ${sub.subject_code} เรียบร้อยแล้ว`)
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถลบรายวิชาได้')
  }
}

function handleClickOutsideDropdown(e) {
  if (subjectDropdownRef.value && !subjectDropdownRef.value.contains(e.target)) {
    showSubjectDropdown.value = false
  }
}

watch(() => classroomStore.selectedClassroomId, (val) => {
  if (val && !gradeClassroomId.value) {
    gradeClassroomId.value = val
  }
  fetchSubjects()
})
watch(gradeClassroomId, fetchSubjects)
watch(selectedSubjectId, (val) => {
  if (val) fetchGradebook()
})
onMounted(async () => {
  fetchTeachers()
  await classroomStore.fetchGradeClassrooms()
  if (classroomStore.selectedClassroomId) {
    gradeClassroomId.value = classroomStore.selectedClassroomId
  } else if (availableGradeClassrooms.value.length > 0) {
    gradeClassroomId.value = availableGradeClassrooms.value[0].id
  }
  fetchSubjects()
  document.addEventListener('click', handleClickOutsideDropdown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutsideDropdown)
})

function clampScore(stu, item) {
  const raw = stu.scores[item.id]
  if (raw === '' || raw === null || raw === undefined) {
    stu.scores[item.id] = null
    return
  }
  let num = Number(raw)
  if (Number.isNaN(num) || num < 0) num = 0
  if (num > item.max_score) num = item.max_score
  stu.scores[item.id] = num
}

function openCreateSubjectModal() {
  editingSubjectId.value = null
  subjectForm.value = {
    subject_code: '',
    subject_name: '',
    credit: 1.0,
    term: 0,
    teacher_id: auth.teacher?.id || '',
    create_default_items: true
  }
  showSubjectModal.value = true
}

function openEditSubjectModal(sub) {
  if (!sub) return
  showSubjectDropdown.value = false
  editingSubjectId.value = sub.id
  subjectForm.value = {
    subject_code: sub.subject_code || '',
    subject_name: sub.subject_name || '',
    credit: Number(sub.credit || 1.0),
    term: Number(sub.term ?? 0),
    teacher_id: sub.teacher_id || '',
    create_default_items: false
  }
  showSubjectModal.value = true
}

async function handleSaveSubject() {
  try {
    if (editingSubjectId.value) {
      await http.put(`/subjects/${editingSubjectId.value}`, {
        subject_code: subjectForm.value.subject_code,
        subject_name: subjectForm.value.subject_name,
        credit: subjectForm.value.credit,
        term: subjectForm.value.term,
        teacher_id: subjectForm.value.teacher_id || null
      })
      showSubjectModal.value = false
      editingSubjectId.value = null
      await fetchSubjects()
      if (selectedSubjectId.value) {
        await fetchGradebook()
      }
      showToast('บันทึกการแก้ไขรายวิชาและครูประจำวิชาเรียบร้อยแล้ว')
    } else {
      const targetRoomId = gradeClassroomId.value || classroomStore.selectedClassroomId
      const { data } = await http.post('/subjects', {
        ...subjectForm.value,
        teacher_id: subjectForm.value.teacher_id || auth.teacher?.id || null,
        classroom_id: targetRoomId
      })
      showSubjectModal.value = false
      subjectForm.value = {
        subject_code: '',
        subject_name: '',
        credit: 1.0,
        term: 0,
        teacher_id: auth.teacher?.id || '',
        create_default_items: true
      }
      await fetchSubjects()
      selectedSubjectId.value = data.id
      showToast('เพิ่มรายวิชาและตารางคะแนนมาตรฐานเรียบร้อยแล้ว')
    }
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกรายวิชาได้')
  }
}

function applySubjectTemplate(tpl) {
  subjectForm.value.subject_code = tpl.subject_code
  subjectForm.value.subject_name = tpl.subject_name
  subjectForm.value.credit = tpl.credit
}

async function handleAddAllBasicSubjects() {
  const targetRoomId = gradeClassroomId.value || classroomStore.selectedClassroomId
  if (!targetRoomId || missingBasicTemplates.value.length === 0) return
  bulkAddingBasic.value = true
  let createdCount = 0
  try {
    for (const tpl of missingBasicTemplates.value) {
      await http.post('/subjects', {
        subject_code: tpl.subject_code,
        subject_name: tpl.subject_name,
        credit: tpl.credit,
        term: 0,
        create_default_items: true,
        classroom_id: targetRoomId
      })
      createdCount += 1
    }
    showSubjectModal.value = false
    await fetchSubjects()
    showToast(`เพิ่มรายวิชาพื้นฐาน ${activeGradeClassroom.value?.grade_level || ''} สำเร็จ ${createdCount} วิชา (พร้อมช่องคะแนน 70:30)`)
  } catch (err) {
    alert(err.response?.data?.message || 'เพิ่มรายวิชาพื้นฐานไม่สำเร็จ')
  } finally {
    bulkAddingBasic.value = false
  }
}

async function handleAddColumn() {
  if (!selectedSubjectId.value) return
  try {
    await http.post(`/subjects/${selectedSubjectId.value}/items`, columnForm.value)
    columnForm.value = { title: '', category: 'collect', max_score: 10 }
    await fetchGradebook()
    showToast('เพิ่มช่องคะแนนใหม่เรียบร้อยแล้ว')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถเพิ่มช่องคะแนนได้')
  }
}

async function handleUpdateColumn(item) {
  if (!item?.id) return
  try {
    await http.put(`/subjects/items/${item.id}`, {
      title: item.title,
      category: item.category,
      max_score: item.max_score
    })
    await fetchGradebook()
    showToast('บันทึกการแก้ไขช่องคะแนนเรียบร้อยแล้ว')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถแก้ไขช่องคะแนนได้')
  }
}

async function handleDeleteColumn(item) {
  if (!confirm(`ต้องการลบช่องคะแนน "${item.title} (${item.max_score} คะแนน)" ใช่หรือไม่?`)) return
  try {
    await http.delete(`/subjects/items/${item.id}`)
    await fetchGradebook()
    showToast('ลบช่องคะแนนแล้ว')
  } catch (err) {
    alert('ไม่สามารถลบช่องคะแนนได้')
  }
}

async function saveAllScores() {
  if (!selectedSubjectId.value) return
  saving.value = true
  try {
    const entries = []
    for (const stu of gradebook.value.students) {
      for (const item of gradebook.value.items) {
        entries.push({
          student_id: stu.id,
          score_item_id: item.id,
          score: stu.scores[item.id]
        })
      }
    }
    await http.post(`/subjects/${selectedSubjectId.value}/scores/bulk`, { entries })
    await fetchGradebook()
    showToast('บันทึกคะแนนและตัดเกรดเรียบร้อยแล้ว!')
  } catch (err) {
    alert(err.response?.data?.message || 'บันทึกคะแนนไม่สำเร็จ')
  } finally {
    saving.value = false
  }
}

function exportGradesExcel() {
  if (!gradebook.value.subject) return
  const sub = gradebook.value.subject
  const rows = computedStudents.value.map((stu) => {
    const row = {
      'เลขที่': stu.student_number,
      'รหัสนักเรียน': stu.student_code,
      'ชื่อ-นามสกุล': `${stu.prefix}${stu.first_name} ${stu.last_name}`
    }
    for (const item of gradebook.value.items) {
      row[`${item.title} (${item.max_score})`] = stu.scores[item.id] ?? ''
    }
    row[`รวม (${totalMaxScore.value})`] = stu.liveTotal
    row['คิดเป็นร้อยละ'] = stu.livePct
    row['ผลการเรียน (เกรด)'] = stu.liveGrade
    return row
  })

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'ผลการเรียน')
  XLSX.writeFile(wb, `ปพ5_${sub.subject_code}_${sub.grade_level}-${sub.room_number}.xlsx`)
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800">
          บันทึกคะแนนเก็บ & ตัดเกรดอัตโนมัติ
          <span v-if="activeGradeClassroom" class="text-indigo-600">
            ({{ activeGradeClassroom.grade_level }}/{{ activeGradeClassroom.room_number }})
          </span>
        </h2>
        <p class="text-sm text-slate-500">
          กรอกคะแนนในตารางได้เลย ระบบจะรวมคะแนนและตัดเกรด 8 ระดับ (0 – 4) ให้ทันทีแบบเรียลไทม์
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 self-start">
        <button
          @click="showSubjectListModal = true"
          :disabled="!gradeClassroomId && !classroomStore.selectedClassroomId"
          class="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
        >
          <List class="w-4 h-4 text-indigo-600" />
          <span>รายวิชา ({{ subjects.length }})</span>
        </button>
        <button
          @click="openCreateSubjectModal"
          :disabled="!gradeClassroomId && !classroomStore.selectedClassroomId"
          class="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
        >
          <PlusCircle class="w-4 h-4 text-indigo-600" />
          <span>เพิ่มรายวิชาใหม่</span>
        </button>
      </div>
    </div>

    <!-- Classroom Switcher for Subject Teachers (shows homeroom + rooms they teach) -->
    <div v-if="availableGradeClassrooms.length > 0" class="flex flex-wrap items-center gap-2">
      <span class="text-xs font-semibold text-slate-500 mr-1">ห้องเรียนที่สอน / ดูแล:</span>
      <button
        v-for="room in availableGradeClassrooms"
        :key="room.id"
        type="button"
        @click="gradeClassroomId = room.id"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors"
        :class="gradeClassroomId === room.id
          ? 'bg-indigo-600 text-white border-indigo-600'
          : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'"
      >
        {{ room.grade_level }}/{{ room.room_number }}
      </button>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2"
    >
      <CheckCircle2 class="w-5 h-5 text-emerald-600" />
      <span>{{ toastMsg }}</span>
    </div>

    <!-- Subject List Dropdown Button -->
    <div v-if="subjects.length > 0" ref="subjectDropdownRef" class="relative w-full max-w-2xl">
      <button
        type="button"
        @click="showSubjectDropdown = !showSubjectDropdown"
        class="w-full px-4 py-3 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-xs transition-all flex items-center justify-between gap-3 text-left"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <BookOpenCheck class="w-5 h-5" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-medium text-slate-400">
              รายวิชาที่เลือก ({{ subjects.length }} วิชา)
            </p>
            <p class="text-sm font-bold text-slate-800 truncate">
              <template v-if="selectedSubject">
                {{ selectedSubject.subject_code }} {{ selectedSubject.subject_name }}
                <span v-if="selectedSubject.teacher_name" class="font-normal text-slate-500">
                  • ครูประจำวิชา: {{ selectedSubject.teacher_name }}
                </span>
              </template>
              <template v-else>เลือกรายวิชา</template>
            </p>
          </div>
        </div>
        <ChevronDown
          class="w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200"
          :class="showSubjectDropdown ? 'rotate-180 text-indigo-600' : ''"
        />
      </button>

      <!-- Dropdown List -->
      <div
        v-if="showSubjectDropdown"
        class="absolute left-0 right-0 mt-2 z-30 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 max-h-80 overflow-y-auto"
      >
        <div class="px-3 pt-1.5 pb-2 sticky top-0 bg-white border-b border-slate-100">
          <div class="relative">
            <Search class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              v-model="subjectSearch"
              type="text"
              placeholder="ค้นหารหัสวิชา ชื่อวิชา หรือครูประจำวิชา..."
              class="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              v-if="subjectSearch"
              type="button"
              @click="subjectSearch = ''"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div v-if="filteredSubjects.length === 0" class="px-4 py-4 text-center text-xs text-slate-400">
          ไม่พบรายวิชาที่ค้นหา
        </div>
        <button
          v-for="sub in filteredSubjects"
          :key="sub.id"
          type="button"
          @click="selectedSubjectId = sub.id; showSubjectDropdown = false"
          class="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors"
          :class="sub.id === selectedSubjectId ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50 text-slate-700'"
        >
          <div class="flex items-center gap-3 min-w-0">
            <BookOpenCheck
              class="w-4 h-4 shrink-0"
              :class="sub.id === selectedSubjectId ? 'text-indigo-600' : 'text-slate-400'"
            />
            <div class="min-w-0">
              <p class="text-sm font-semibold truncate">
                {{ sub.subject_code }} {{ sub.subject_name }}
              </p>
              <p class="text-xs text-slate-500 truncate">
                {{ sub.teacher_name ? `ครูประจำวิชา: ${sub.teacher_name}` : 'ยังไม่ระบุครูประจำวิชา' }}
                • เต็ม {{ Number(sub.total_max_score || 0) }} คะแนน
              </p>
            </div>
          </div>
          <Check v-if="sub.id === selectedSubjectId" class="w-4 h-4 text-indigo-600 shrink-0" />
        </button>
      </div>
    </div>

    <div v-else class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
      <p class="text-slate-600 font-medium">ยังไม่มีรายวิชาสำหรับห้องเรียนนี้</p>
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <button
          @click="openCreateSubjectModal"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 inline-flex items-center gap-2"
        >
          <PlusCircle class="w-4 h-4" />
          <span>สร้างรายวิชาแรก (พร้อมช่องคะแนนมาตรฐาน 70:30)</span>
        </button>
        <button
          v-if="missingBasicTemplates.length > 0"
          @click="handleAddAllBasicSubjects"
          :disabled="bulkAddingBasic"
          class="px-4 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-sm font-semibold hover:bg-indigo-100 inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Sparkles class="w-4 h-4" />
          <span>
            {{ bulkAddingBasic ? 'กำลังเพิ่มวิชาพื้นฐาน...' : `เพิ่มวิชาพื้นฐาน ${classroomStore.selectedClassroom?.grade_level || ''} ทั้ง 8 กลุ่มสาระ` }}
          </span>
        </button>
      </div>
    </div>

    <!-- Gradebook Area -->
    <template v-if="selectedSubjectId && gradebook.subject">
      <!-- Toolbar & Grade Summary -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-bold text-slate-800 text-lg">
              {{ gradebook.subject.subject_code }} {{ gradebook.subject.subject_name }}
            </h3>
            <p class="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                คะแนนเต็มรวมทุกช่องปัจจุบัน:
                <span
                  class="font-bold"
                  :class="totalMaxScore === 100 ? 'text-emerald-600' : 'text-amber-600'"
                >
                  {{ totalMaxScore }} คะแนน
                </span>
                <span v-if="totalMaxScore !== 100"> (ระบบปรับเทียบเป็นร้อยละ 100 เพื่อตัดเกรดให้อัตโนมัติ)</span>
              </span>
              <span v-if="gradebook.subject.teacher_name">• ครูประจำวิชา: <strong>{{ gradebook.subject.teacher_name }}</strong></span>
              <span v-if="gradebook.last_recorded_by" class="text-emerald-700">• บันทึกคะแนนล่าสุดโดย: <strong>{{ gradebook.last_recorded_by }}</strong></span>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              @click="showColumnModal = true"
              class="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-1.5"
            >
              <Columns class="w-4 h-4 text-indigo-600" />
              <span>ช่องคะแนน ({{ gradebook.items.length }})</span>
            </button>
            <router-link
              to="/report-cards"
              class="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold flex items-center gap-1.5"
            >
              <Printer class="w-4 h-4" />
              <span>ออกใบ ปพ.6</span>
            </router-link>
            <button
              @click="exportGradesExcel"
              class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <Download class="w-4 h-4" />
              <span>Export Excel</span>
            </button>
            <button
              @click="saveAllScores"
              :disabled="saving"
              class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 shadow-sm"
            >
              <Save class="w-4 h-4" />
              <span>{{ saving ? 'กำลังบันทึก...' : 'บันทึกคะแนน' }}</span>
            </button>
          </div>
        </div>

        <!-- Grade Distribution Pills -->
        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <span class="text-slate-500 font-medium mr-1">สรุปจำนวนเกรด:</span>
          <span
            v-for="g in ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0']"
            :key="g"
            class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
          >
            เกรด {{ g }}: <strong class="text-indigo-700">{{ gradeDistribution[g] }}</strong> คน
          </span>
        </div>
      </div>

      <!-- Spreadsheet Table -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <!-- Student Search Bar -->
        <div class="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
          <div class="relative w-full sm:w-80">
            <Search class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              v-model="studentSearch"
              type="text"
              placeholder="ค้นหาชื่อ-นามสกุล หรือเลขที่นักเรียน..."
              class="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              v-if="studentSearch"
              type="button"
              @click="studentSearch = ''"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="ล้างคำค้นหา"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
          <p class="text-xs text-slate-500">
            แสดง <strong class="text-slate-700">{{ filteredStudents.length }}</strong> จาก {{ computedStudents.length }} คน
          </p>
        </div>

        <div v-if="loading" class="p-8 text-center text-slate-500 text-sm">กำลังโหลดตารางคะแนน...</div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm text-left border-collapse">
            <thead class="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th class="py-3 px-3 text-center w-14 border-r border-slate-200">เลขที่</th>
                <th class="py-3 px-4 min-w-[200px] border-r border-slate-200">ชื่อ - นามสกุล</th>
                <th
                  v-for="item in gradebook.items"
                  :key="item.id"
                  class="py-2.5 px-3 text-center min-w-[125px] border-r border-slate-200"
                  :class="item.category === 'exam' ? 'bg-amber-50/70' : ''"
                >
                  <div class="font-semibold text-xs leading-tight">{{ item.title }}</div>
                  <div class="text-[11px] text-indigo-600 font-bold mt-0.5">
                    เต็ม {{ item.max_score }}
                  </div>
                </th>
                <th class="py-3 px-3 text-center w-24 bg-indigo-50/60 font-bold text-indigo-900">
                  รวม ({{ totalMaxScore }})
                </th>
                <th class="py-3 px-3 text-center w-24 bg-indigo-50/60 font-bold text-indigo-900">
                  เกรด
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="filteredStudents.length === 0">
                <td :colspan="gradebook.items.length + 4" class="py-8 text-center text-sm text-slate-400">
                  ไม่พบนักเรียนที่ตรงกับคำค้นหา "{{ studentSearch }}"
                </td>
              </tr>
              <tr
                v-for="stu in filteredStudents"
                :key="stu.id"
                class="hover:bg-slate-50/70"
              >
                <td class="py-2.5 px-3 text-center font-bold text-slate-700 border-r border-slate-100">
                  {{ stu.student_number }}
                </td>
                <td class="py-2.5 px-4 font-medium text-slate-800 border-r border-slate-100">
                  {{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}
                </td>
                <td
                  v-for="item in gradebook.items"
                  :key="item.id"
                  class="p-1.5 text-center border-r border-slate-100"
                  :class="item.category === 'exam' ? 'bg-amber-50/30' : ''"
                >
                  <input
                    v-model="stu.scores[item.id]"
                    type="number"
                    step="0.5"
                    min="0"
                    :max="item.max_score"
                    @blur="clampScore(stu, item)"
                    placeholder="-"
                    class="w-20 text-center py-1.5 px-2 rounded-lg border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none font-semibold text-slate-800 bg-white"
                  />
                </td>
                <td class="py-2.5 px-3 text-center font-bold text-slate-800 bg-indigo-50/20">
                  {{ stu.liveTotal }}
                </td>
                <td class="py-2.5 px-3 text-center bg-indigo-50/20">
                  <span
                    class="inline-block min-w-[42px] py-1 px-2.5 rounded-full text-xs font-extrabold"
                    :class="gradeBadgeCls(stu.liveGrade)"
                  >
                    {{ stu.liveGrade }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- Modal: Subject List & Teacher Assignment -->
    <div v-if="showSubjectListModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-xl max-h-[88vh] flex flex-col">
        <div class="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2">
              <List class="w-5 h-5 text-indigo-600" />
              <span>รายการรายวิชาทั้งหมด ({{ classroomStore.selectedClassroomLabel }})</span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">กำหนดครูประจำวิชา แก้ไขข้อมูลรายวิชา หรือลบรายวิชาได้จากตารางนี้</p>
          </div>
          <button
            type="button"
            @click="showSubjectListModal = false; openCreateSubjectModal()"
            class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <PlusCircle class="w-4 h-4" />
            <span>เพิ่มรายวิชาใหม่</span>
          </button>
        </div>

        <div class="overflow-y-auto flex-1 py-4">
          <div v-if="subjects.length === 0" class="py-10 text-center text-sm text-slate-500">
            ยังไม่มีรายวิชาในห้องเรียนนี้
          </div>
          <table v-else class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th class="py-2.5 px-3 text-left font-semibold">รหัสวิชา</th>
                <th class="py-2.5 px-3 text-left font-semibold">ชื่อรายวิชา</th>
                <th class="py-2.5 px-3 text-center font-semibold">หน่วยกิต</th>
                <th class="py-2.5 px-3 text-left font-semibold">ครูประจำวิชา</th>
                <th class="py-2.5 px-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="sub in subjects" :key="sub.id" class="hover:bg-slate-50/70">
                <td class="py-2.5 px-3 font-semibold text-indigo-700 whitespace-nowrap">
                  {{ sub.subject_code }}
                </td>
                <td class="py-2.5 px-3 font-medium text-slate-800">
                  {{ sub.subject_name }}
                </td>
                <td class="py-2.5 px-3 text-center text-slate-600">
                  {{ sub.credit }}
                </td>
                <td class="py-2.5 px-3">
                  <select
                    :value="sub.teacher_id || ''"
                    @change="handleAssignSubjectTeacher($event.target.value, sub.id)"
                    class="w-full min-w-[180px] border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="">-- ยังไม่ระบุครูประจำวิชา --</option>
                    <option v-for="t in teachers" :key="t.id" :value="t.id">
                      {{ t.full_name }}
                    </option>
                  </select>
                </td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  <div class="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      @click="showSubjectListModal = false; openEditSubjectModal(sub)"
                      class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Pencil class="w-3.5 h-3.5 text-indigo-600" />
                      <span>แก้ไข</span>
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteSubject(sub)"
                      class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>ลบ</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            @click="showSubjectListModal = false"
            class="px-5 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>

    <!-- Modal: Create / Edit Subject -->
    <div v-if="showSubjectModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <h3 class="text-lg font-bold text-slate-800 mb-4">
          {{ editingSubjectId ? 'แก้ไขรายวิชา / ครูประจำวิชา' : 'เพิ่มรายวิชาที่สอน' }}
        </h3>

        <!-- Quick-pick Basic Curriculum Templates (8 Learning Areas) -->
        <div
          v-if="!editingSubjectId && basicCurriculumTemplates.length > 0"
          class="mb-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-slate-700">
              เลือกรายวิชาพื้นฐาน 8 กลุ่มสาระ ({{ classroomStore.selectedClassroom?.grade_level }})
            </span>
            <button
              v-if="missingBasicTemplates.length > 0"
              type="button"
              @click="handleAddAllBasicSubjects"
              :disabled="bulkAddingBasic"
              class="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 inline-flex items-center gap-1 disabled:opacity-60"
            >
              <Sparkles class="w-3.5 h-3.5" />
              <span>{{ bulkAddingBasic ? 'กำลังเพิ่ม...' : `เพิ่มที่เหลือทั้งหมด (${missingBasicTemplates.length} วิชา)` }}</span>
            </button>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="tpl in basicCurriculumTemplates"
              :key="tpl.subject_code"
              type="button"
              :disabled="existingSubjectCodes.has(tpl.subject_code.toUpperCase())"
              @click="applySubjectTemplate(tpl)"
              class="px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors text-left"
              :class="existingSubjectCodes.has(tpl.subject_code.toUpperCase())
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-not-allowed opacity-75'
                : subjectForm.subject_code === tpl.subject_code
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'"
            >
              {{ existingSubjectCodes.has(tpl.subject_code.toUpperCase()) ? '✓ ' : '' }}{{ tpl.subject_code }} {{ tpl.subject_name }}
            </button>
          </div>
        </div>

        <form @submit.prevent="handleSaveSubject" class="space-y-3.5">
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">รหัสวิชา</label>
              <input
                v-model="subjectForm.subject_code"
                type="text"
                required
                placeholder="เช่น ว14101"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div class="col-span-2">
              <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อรายวิชา</label>
              <input
                v-model="subjectForm.subject_name"
                type="text"
                required
                placeholder="เช่น วิทยาศาสตร์ ป.4"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">หน่วยกิต/น้ำหนัก</label>
              <input
                v-model.number="subjectForm.credit"
                type="number"
                step="0.5"
                min="0.5"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">รูปแบบการตัดเกรด</label>
              <select v-model.number="subjectForm.term" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option :value="0">รายปีการศึกษา (ประถมฯ)</option>
                <option :value="1">ภาคเรียนที่ 1</option>
                <option :value="2">ภาคเรียนที่ 2</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ครูประจำวิชา</label>
            <select v-model="subjectForm.teacher_id" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
              <option value="">-- ไม่ระบุ --</option>
              <option v-for="t in teachers" :key="t.id" :value="t.id">
                {{ t.full_name }} ({{ t.position_title || 'ครูผู้สอน' }})
              </option>
            </select>
          </div>

          <label v-if="!editingSubjectId" class="flex items-center gap-2 pt-1 text-sm text-slate-700 cursor-pointer">
            <input v-model="subjectForm.create_default_items" type="checkbox" class="rounded text-indigo-600" />
            <span>สร้างช่องคะแนนเริ่มต้น 70:30 (เต็ม 100) ให้อัตโนมัติ</span>
          </label>

          <div class="flex justify-end gap-2 pt-3">
            <button
              type="button"
              @click="showSubjectModal = false; editingSubjectId = null"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              {{ editingSubjectId ? 'บันทึกการแก้ไข' : 'สร้างรายวิชา' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal: Score Columns List & Add New -->
    <div v-if="showColumnModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl max-h-[88vh] flex flex-col">
        <div class="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 class="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Columns class="w-5 h-5 text-indigo-600" />
              <span>รายการช่องคะแนน ({{ gradebook.subject?.subject_code }} {{ gradebook.subject?.subject_name }})</span>
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">
              คะแนนเต็มรวมทั้งหมด:
              <strong :class="totalMaxScore === 100 ? 'text-emerald-600' : 'text-amber-600'">{{ totalMaxScore }} คะแนน</strong>
              • แก้ไข ลบ หรือเพิ่มช่องคะแนนใหม่ได้จากหน้าต่างนี้
            </p>
          </div>
          <button
            type="button"
            @click="showColumnModal = false"
            class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="ปิดหน้าต่าง"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <!-- Existing Score Columns List -->
        <div class="overflow-y-auto flex-1 py-4">
          <div v-if="gradebook.items.length === 0" class="py-8 text-center text-sm text-slate-400">
            ยังไม่มีช่องคะแนนในรายวิชานี้
          </div>
          <table v-else class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-600 border-b border-slate-200">
                <th class="py-2 px-3 text-center w-12 font-semibold">#</th>
                <th class="py-2 px-3 text-left font-semibold">ชื่อช่องคะแนน</th>
                <th class="py-2 px-3 text-left font-semibold">ประเภท</th>
                <th class="py-2 px-3 text-center w-24 font-semibold">เต็ม</th>
                <th class="py-2 px-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="(item, idx) in gradebook.items" :key="item.id" class="hover:bg-slate-50/70">
                <td class="py-2 px-3 text-center text-slate-400 font-semibold">{{ idx + 1 }}</td>
                <td class="py-2 px-3">
                  <input
                    v-model="item.title"
                    type="text"
                    class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </td>
                <td class="py-2 px-3">
                  <select
                    v-model="item.category"
                    class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="collect">คะแนนเก็บระหว่างเรียน</option>
                    <option value="exam">สอบปลายภาค/ปลายปี</option>
                  </select>
                </td>
                <td class="py-2 px-3">
                  <input
                    v-model.number="item.max_score"
                    type="number"
                    min="1"
                    max="100"
                    class="w-20 text-center border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-indigo-700 focus:outline-none focus:border-indigo-500"
                  />
                </td>
                <td class="py-2 px-3 text-right whitespace-nowrap">
                  <div class="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      @click="handleUpdateColumn(item)"
                      class="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Save class="w-3.5 h-3.5" />
                      <span>บันทึก</span>
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteColumn(item)"
                      class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>ลบ</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Add New Column Form -->
        <form @submit.prevent="handleAddColumn" class="pt-4 border-t border-slate-200 space-y-3">
          <p class="text-xs font-bold text-slate-700">เพิ่มช่องคะแนนใหม่</p>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div class="sm:col-span-5">
              <label class="block text-[11px] font-medium text-slate-500 mb-1">ชื่อช่องคะแนน / หน่วยการเรียนรู้</label>
              <input
                v-model="columnForm.title"
                type="text"
                required
                placeholder="เช่น หน่วยที่ 3 / สอบกลางปี"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div class="sm:col-span-3">
              <label class="block text-[11px] font-medium text-slate-500 mb-1">ประเภทคะแนน</label>
              <select v-model="columnForm.category" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option value="collect">คะแนนเก็บระหว่างเรียน</option>
                <option value="exam">สอบปลายภาค/ปลายปี</option>
              </select>
            </div>
            <div class="sm:col-span-2">
              <label class="block text-[11px] font-medium text-slate-500 mb-1">คะแนนเต็ม</label>
              <input
                v-model.number="columnForm.max_score"
                type="number"
                min="1"
                max="100"
                required
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-center font-semibold"
              />
            </div>
            <div class="sm:col-span-2">
              <button
                type="submit"
                class="w-full py-2 px-3 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 inline-flex items-center justify-center gap-1"
              >
                <PlusCircle class="w-4 h-4" />
                <span>เพิ่ม</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
