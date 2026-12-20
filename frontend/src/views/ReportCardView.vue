<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import { useSchoolStore } from '../stores/school'
import { Printer, ArrowLeft, Users, User } from 'lucide-vue-next'

const router = useRouter()
const classroomStore = useClassroomStore()
const schoolStore = useSchoolStore()

const loading = ref(false)
const errorMsg = ref('')
const printMode = ref('single') // 'single' | 'all'
const layoutMode = ref('compact') // 'compact' (official 1-page) | 'booklet' (4-page)
const selectedStudentId = ref(0)
let fetchSeq = 0

const traitItems = [
  { key: 'c1_nation', label: '1. รักชาติ ศาสน์ กษัตริย์' },
  { key: 'c2_honesty', label: '2. ซื่อสัตย์สุจริต' },
  { key: 'c3_discipline', label: '3. มีวินัย' },
  { key: 'c4_learning', label: '4. ใฝ่เรียนรู้' },
  { key: 'c5_sufficiency', label: '5. อยู่อย่างพอเพียง' },
  { key: 'c6_commitment', label: '6. มุ่งมั่นในการทำงาน' },
  { key: 'c7_thai_identity', label: '7. รักความเป็นไทย' },
  { key: 'c8_public_mind', label: '8. มีจิตสาธารณะ' }
]

const activityItems = [
  '1. กิจกรรมแนะแนว',
  '2. กิจกรรมนักเรียน (ลูกเสือ-เนตรนารี / ชุมนุม)',
  '3. กิจกรรมเพื่อสังคมและสาธารณประโยชน์'
]
const schoolName = ref(
  schoolStore.schoolName && schoolStore.schoolName !== 'ผู้ช่วยครูประถมฯ'
    ? schoolStore.schoolName
    : 'โรงเรียนประถมศึกษา'
)

watch(
  () => schoolStore.schoolName,
  (val) => {
    if (val && val !== 'ผู้ช่วยครูประถมฯ') {
      schoolName.value = val
    }
  }
)

const students = ref([])
const subjects = ref([])
const gradebooksBySubject = ref({})
const attendanceByStudent = ref({})
const evaluationsByStudent = ref({})

const levelLabels = {
  3: 'ดีเยี่ยม (3)',
  2: 'ดี (2)',
  1: 'ผ่าน (1)',
  0: 'ไม่ผ่าน (0)'
}

function calcGradeFromPercent(score, maxTotal) {
  if (!maxTotal || maxTotal <= 0) return { pct: 0, grade: 0 }
  const pct = Math.round((score / maxTotal) * 10000) / 100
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

async function fetchReportData() {
  const cid = classroomStore.selectedClassroomId
  if (!cid) {
    students.value = []
    subjects.value = []
    loading.value = false
    return
  }
  const seq = ++fetchSeq
  loading.value = true
  errorMsg.value = ''
  try {
    const [stuRes, subRes, attRes, evalRes] = await Promise.all([
      http.get('/students', { params: { classroom_id: cid } }),
      http.get('/subjects', { params: { classroom_id: cid } }),
      http.get('/attendance/stats', { params: { classroom_id: cid } }),
      http.get('/evaluations', { params: { classroom_id: cid } })
    ])
    if (seq !== fetchSeq) return

    students.value = stuRes.data || []
    subjects.value = subRes.data || []

    const attMap = {}
    for (const row of attRes.data || []) {
      attMap[row.student_id] = row
    }
    attendanceByStudent.value = attMap

    const evalMap = {}
    for (const row of evalRes.data?.students || []) {
      evalMap[row.student_id] = row
    }
    evaluationsByStudent.value = evalMap

    const gbEntries = await Promise.all(
      subjects.value.map(async (sub) => {
        const { data } = await http.get(`/subjects/${sub.id}/gradebook`)
        return [sub.id, data]
      })
    )
    if (seq !== fetchSeq) return
    gradebooksBySubject.value = Object.fromEntries(gbEntries)

    if (students.value.length > 0) {
      const exists = students.value.some((s) => s.id === selectedStudentId.value)
      if (!exists) selectedStudentId.value = students.value[0].id
    } else {
      selectedStudentId.value = 0
    }
  } catch (err) {
    if (seq !== fetchSeq) return
    errorMsg.value = err.response?.data?.message || 'ไม่สามารถโหลดข้อมูล ปพ.6 ได้ กรุณาลองรีเฟรชหน้าใหม่อีกครั้ง'
  } finally {
    if (seq === fetchSeq) {
      loading.value = false
    }
  }
}

watch(() => classroomStore.selectedClassroomId, fetchReportData)
onMounted(fetchReportData)

const reportCards = computed(() => {
  return students.value.map((stu) => {
    const sid = stu.id
    let totalWeightedGrade = 0
    let totalCredits = 0

    const subjectRows = subjects.value.map((sub) => {
      const gb = gradebooksBySubject.value[sub.id]
      const items = gb?.items || []
      const maxTotal = items.reduce((s, i) => s + Number(i.max_score || 0), 0)
      const gbStu = (gb?.students || []).find((gs) => (gs.student_id || gs.id) === sid)

      let sum = 0
      let hasAnyScore = false
      if (gbStu) {
        for (const item of items) {
          const val = gbStu.scores?.[item.id]
          if (val !== '' && val !== null && val !== undefined && !Number.isNaN(Number(val))) {
            sum += Number(val)
            hasAnyScore = true
          }
        }
      }
      sum = Math.round(sum * 100) / 100
      const { pct, grade } = calcGradeFromPercent(sum, maxTotal)
      const credit = Number(sub.credit || 1)
      const hours = Math.round(credit * 40)
      const codeStr = String(sub.subject_code || '').trim()
      const subjectType = codeStr.length >= 4 && codeStr[3] === '2' ? 'เพิ่มเติม' : 'พื้นฐาน'
      const term = Number(sub.term ?? 0)
      if (hasAnyScore && maxTotal > 0) {
        totalWeightedGrade += grade * credit
        totalCredits += credit
      }

      return {
        id: sub.id,
        code: sub.subject_code,
        name: sub.subject_name,
        credit,
        hours,
        subjectType,
        term,
        score: sum,
        maxScore: maxTotal,
        pct,
        grade,
        hasAnyScore
      }
    })

    const basicRows = subjectRows.filter((r) => r.subjectType === 'พื้นฐาน')
    const extraRows = subjectRows.filter((r) => r.subjectType === 'เพิ่มเติม')
    const basicCredits = basicRows.reduce((s, r) => s + r.credit, 0)
    const basicHours = basicRows.reduce((s, r) => s + r.hours, 0)
    const extraCredits = extraRows.reduce((s, r) => s + r.credit, 0)
    const extraHours = extraRows.reduce((s, r) => s + r.hours, 0)

    const gradeNumMatch = String(classroomStore.selectedClassroom?.grade_level || '').match(/[1-6]/)
    const gNum = gradeNumMatch ? gradeNumMatch[0] : '4'
    const officialActivities = [
      { code: `ก1${gNum}901`, name: 'แนะแนว', hours: 40 },
      { code: `ก1${gNum}902`, name: 'ลูกเสือ เนตรนารี', hours: 40 },
      { code: `ก1${gNum}903`, name: 'ชุมนุม', hours: 30 },
      { code: `ก1${gNum}904`, name: 'กิจกรรมเพื่อสังคมและสาธารณประโยชน์', hours: 10 }
    ]

    const gpa = totalCredits > 0 ? (totalWeightedGrade / totalCredits).toFixed(2) : '-'
    const att = attendanceByStudent.value[sid] || {
      total_days: 0,
      present_days: 0,
      late_days: 0,
      sick_days: 0,
      personal_days: 0,
      absent_days: 0,
      attendance_rate: 100
    }
    const ev = evaluationsByStudent.value[sid] || {
      reading_thinking_writing: 3,
      c1_nation: 3,
      c2_honesty: 3,
      c3_discipline: 3,
      c4_learning: 3,
      c5_sufficiency: 3,
      c6_commitment: 3,
      c7_thai_identity: 3,
      c8_public_mind: 3,
      desirable_overall: 3,
      activity_result: 'ผ',
      teacher_comment: ''
    }

    return {
      student: stu,
      subjectRows,
      officialActivities,
      basicCredits,
      basicHours,
      extraCredits,
      extraHours,
      totalAllCredits: basicCredits + extraCredits,
      totalAllHours: basicHours + extraHours,
      gpa,
      attendance: att,
      evaluation: ev
    }
  })
})

const visibleCards = computed(() => {
  if (printMode.value === 'all') return reportCards.value
  return reportCards.value.filter((c) => c.student.id === selectedStudentId.value)
})

function handlePrint() {
  window.print()
}
</script>

<template>
  <div class="space-y-5">
    <!-- Controls (hidden when printing) -->
    <div class="no-print bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="flex items-center gap-3">
          <button
            @click="router.push('/grades')"
            class="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            title="กลับหน้าคะแนน"
          >
            <ArrowLeft class="w-4 h-4" />
          </button>
          <div>
            <h2 class="text-xl font-bold text-slate-800">ออกใบรายงานผลการพัฒนาคุณภาพผู้เรียน (ปพ.6)</h2>
            <p class="text-xs text-slate-500">
              รวมคะแนนทุกวิชา เวลาเรียน (%) และผลประเมินคุณลักษณะฯ จัดหน้า A4 พร้อมสั่งพิมพ์หรือบันทึก PDF
            </p>
          </div>
        </div>

        <button
          @click="handlePrint"
          :disabled="loading || visibleCards.length === 0"
          class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm"
        >
          <Printer class="w-4 h-4" />
          <span>{{ printMode === 'all' ? `สั่งพิมพ์ทั้งห้อง (${visibleCards.length} คน)` : 'สั่งพิมพ์ / บันทึก PDF' }}</span>
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
        <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            @click="printMode = 'single'"
            class="px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            :class="printMode === 'single' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'"
          >
            <User class="w-3.5 h-3.5" />
            <span>พิมพ์รายบุคคล</span>
          </button>
          <button
            type="button"
            @click="printMode = 'all'"
            class="px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            :class="printMode === 'all' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'"
          >
            <Users class="w-3.5 h-3.5" />
            <span>พิมพ์ทั้งห้อง (คนละ 1 ชุด)</span>
          </button>
        </div>

        <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            @click="layoutMode = 'compact'"
            class="px-3 py-1.5 rounded-lg transition-colors"
            :class="layoutMode === 'compact' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'"
          >
            แบบฟอร์ม ปพ.6 (1 หน้า)
          </button>
          <button
            type="button"
            @click="layoutMode = 'booklet'"
            class="px-3 py-1.5 rounded-lg transition-colors"
            :class="layoutMode === 'booklet' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'"
          >
            ชุดสมุดพก (4 หน้า)
          </button>
        </div>

        <div v-if="printMode === 'single'" class="flex items-center gap-2">
          <label class="text-xs font-medium text-slate-600">เลือกนักเรียน:</label>
          <select
            v-model.number="selectedStudentId"
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-medium bg-white"
          >
            <option v-for="stu in students" :key="stu.id" :value="stu.id">
              เลขที่ {{ stu.student_number }} • {{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}
            </option>
          </select>
        </div>

        <div class="flex items-center gap-2 ml-auto">
          <label class="text-xs font-medium text-slate-600">ชื่อโรงเรียนบนหัวกระดาษ:</label>
          <input
            v-model="schoolName"
            type="text"
            class="border border-slate-200 rounded-xl px-3 py-1.5 text-sm w-56"
            placeholder="โรงเรียนประถมศึกษา"
          />
        </div>
      </div>
    </div>

    <div v-if="loading" class="no-print bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
      กำลังรวบรวมข้อมูลผลการเรียนของนักเรียน...
    </div>

    <div v-else-if="errorMsg" class="no-print bg-rose-50 rounded-2xl border border-rose-200 p-6 text-center text-rose-700 text-sm font-medium space-y-2">
      <p>{{ errorMsg }}</p>
      <button
        type="button"
        @click="fetchReportData"
        class="px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
      >
        ลองโหลดใหม่
      </button>
    </div>

    <div v-else-if="visibleCards.length === 0" class="no-print bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
      ยังไม่มีรายชื่อนักเรียนในห้องเรียนนี้
    </div>

    <!-- Printable A4 Report Cards -->
    <div v-else class="space-y-8">
      <template v-for="card in visibleCards" :key="card.student.id">
        <!-- BOOKLET MODE: 4 A4 Pages per Student (Official PP.6 Style) -->
        <template v-if="layoutMode === 'booklet'">
          <!-- Page 1: Cover, Student Profile & Attendance -->
          <section class="report-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8 max-w-4xl mx-auto space-y-5">
            <div class="relative text-center border-b-2 border-slate-800 pb-4">
              <span class="absolute top-0 right-0 px-3 py-0.5 border-2 border-slate-800 rounded text-xs font-bold text-slate-900">
                ปพ.6
              </span>
              <img
                v-if="schoolStore.logoData"
                :src="schoolStore.logoData"
                alt="โลโก้โรงเรียน"
                class="w-16 h-16 mx-auto mb-2 object-contain"
              />
              <p class="text-lg font-bold text-slate-900">{{ schoolName }}</p>
              <p v-if="schoolStore.schoolSubtitle && schoolStore.schoolSubtitle !== 'ระบบบริหารห้องเรียน ปพ.5'" class="text-xs text-slate-600">
                {{ schoolStore.schoolSubtitle }}
              </p>
              <h1 class="text-xl font-bold text-slate-900 mt-1">แบบรายงานผลการพัฒนาคุณภาพผู้เรียนรายบุคคล (ปพ.6)</h1>
              <p class="text-xs text-slate-600 mt-1">
                ระดับประถมศึกษา • ชั้นประถมศึกษาปีที่ {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
                • ปีการศึกษา {{ classroomStore.selectedClassroom?.academic_year }}
              </p>
            </div>

            <!-- Student Info + Photo Boxes -->
            <div class="flex flex-col sm:flex-row gap-4 items-start">
              <div class="flex-1 w-full grid grid-cols-2 gap-3 bg-slate-50 border border-slate-300 rounded-xl p-4 text-sm">
                <div class="col-span-2">
                  <span class="text-slate-500 text-xs block">ชื่อ - นามสกุลนักเรียน</span>
                  <span class="font-bold text-base text-slate-900">
                    {{ card.student.prefix }}{{ card.student.first_name }} {{ card.student.last_name }}
                  </span>
                </div>
                <div>
                  <span class="text-slate-500 text-xs block">รหัสประจำตัวนักเรียน</span>
                  <span class="font-semibold font-mono">{{ card.student.student_code }}</span>
                </div>
                <div>
                  <span class="text-slate-500 text-xs block">เลขที่ / ห้องเรียน</span>
                  <span class="font-semibold">
                    เลขที่ {{ card.student.student_number }} ({{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }})
                  </span>
                </div>
                <div>
                  <span class="text-slate-500 text-xs block">เบอร์โทรผู้ปกครอง</span>
                  <span class="font-semibold">{{ card.student.guardian_phone || '-' }}</span>
                </div>
                <div>
                  <span class="text-slate-500 text-xs block">ครูประจำชั้น</span>
                  <span class="font-semibold">{{ classroomStore.selectedClassroom?.homeroom_teacher_name || '-' }}</span>
                </div>
              </div>

              <div class="flex gap-2.5 shrink-0 mx-auto sm:mx-0">
                <div class="w-24 h-28 border border-slate-400 rounded-lg flex flex-col items-center justify-center text-[11px] text-slate-500 bg-slate-50/50">
                  <span>รูปถ่าย 1 นิ้ว</span>
                  <span class="font-semibold mt-0.5">(ป.1–ป.3)</span>
                </div>
                <div class="w-24 h-28 border border-slate-400 rounded-lg flex flex-col items-center justify-center text-[11px] text-slate-500 bg-slate-50/50">
                  <span>รูปถ่าย 1 นิ้ว</span>
                  <span class="font-semibold mt-0.5">(ป.4–ป.6)</span>
                </div>
              </div>
            </div>

            <!-- Promotion / Academic History -->
            <div>
              <h3 class="text-sm font-bold text-slate-800 mb-2">บันทึกการเลื่อนชั้นและประวัติการศึกษา</h3>
              <table class="w-full text-xs border border-slate-300 border-collapse">
                <thead class="bg-slate-100">
                  <tr>
                    <th class="py-2 px-3 border border-slate-300 w-24 text-center">ปีการศึกษา</th>
                    <th class="py-2 px-3 border border-slate-300 w-28 text-center">ระดับชั้น</th>
                    <th class="py-2 px-3 border border-slate-300 text-left">สถานศึกษา</th>
                    <th class="py-2 px-3 border border-slate-300 text-left">ครูประจำชั้น</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="py-2 px-3 border border-slate-300 text-center font-semibold">
                      {{ classroomStore.selectedClassroom?.academic_year }}
                    </td>
                    <td class="py-2 px-3 border border-slate-300 text-center font-semibold">
                      {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
                    </td>
                    <td class="py-2 px-3 border border-slate-300">{{ schoolName }}</td>
                    <td class="py-2 px-3 border border-slate-300">{{ classroomStore.selectedClassroom?.homeroom_teacher_name || '-' }}</td>
                  </tr>
                  <tr v-for="blank in 2" :key="blank">
                    <td class="py-3 px-3 border border-slate-300">&nbsp;</td>
                    <td class="py-3 px-3 border border-slate-300"></td>
                    <td class="py-3 px-3 border border-slate-300"></td>
                    <td class="py-3 px-3 border border-slate-300"></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Attendance Summary -->
            <div>
              <h3 class="text-sm font-bold text-slate-800 mb-2">สรุปสถิติเวลาเรียน (ปีการศึกษา {{ classroomStore.selectedClassroom?.academic_year }})</h3>
              <table class="w-full text-xs border border-slate-300 border-collapse text-center">
                <thead class="bg-slate-100">
                  <tr>
                    <th class="py-2 px-2 border border-slate-300">วันเรียนทั้งหมด (วัน)</th>
                    <th class="py-2 px-2 border border-slate-300">มาเรียน (วัน)</th>
                    <th class="py-2 px-2 border border-slate-300">มาสาย (วัน)</th>
                    <th class="py-2 px-2 border border-slate-300">ลาป่วย/ลากิจ (วัน)</th>
                    <th class="py-2 px-2 border border-slate-300">ขาดเรียน (วัน)</th>
                    <th class="py-2 px-2 border border-slate-300">ร้อยละเวลาเรียน</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="font-bold text-sm">
                    <td class="py-2.5 px-2 border border-slate-300">{{ card.attendance.total_days }}</td>
                    <td class="py-2.5 px-2 border border-slate-300 text-emerald-700">{{ card.attendance.present_days }}</td>
                    <td class="py-2.5 px-2 border border-slate-300 text-amber-700">{{ card.attendance.late_days }}</td>
                    <td class="py-2.5 px-2 border border-slate-300">{{ Number(card.attendance.sick_days || 0) + Number(card.attendance.personal_days || 0) }}</td>
                    <td class="py-2.5 px-2 border border-slate-300 text-rose-700">{{ card.attendance.absent_days }}</td>
                    <td class="py-2.5 px-2 border border-slate-300 text-indigo-700">{{ card.attendance.attendance_rate }}%</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="text-right text-[11px] text-slate-500 pt-2">
              แบบ ปพ.6 • หน้า 1 / 4
            </div>
          </section>

          <!-- Page 2: Part 1 - 8 Learning Areas Academic Grades -->
          <section class="report-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8 max-w-4xl mx-auto space-y-5">
            <div class="flex items-center justify-between border-b border-slate-300 pb-3 text-xs">
              <div>
                <p class="font-bold text-sm text-slate-900">ส่วนที่ 1 ผลการเรียน 8 กลุ่มสาระการเรียนรู้</p>
                <p class="text-slate-600">
                  นักเรียน: <strong>{{ card.student.prefix }}{{ card.student.first_name }} {{ card.student.last_name }}</strong>
                  • รหัส {{ card.student.student_code }} • ชั้น {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
                </p>
              </div>
              <span class="px-2 py-0.5 border border-slate-800 rounded font-bold">ปพ.6</span>
            </div>

            <table class="w-full text-xs border border-slate-300 border-collapse">
              <thead class="bg-slate-100 text-slate-800">
                <tr>
                  <th class="py-2 px-2 border border-slate-300 w-10 text-center">ที่</th>
                  <th class="py-2 px-2 border border-slate-300 w-24 text-center">รหัสวิชา</th>
                  <th class="py-2 px-3 border border-slate-300 text-left">รายวิชา (กลุ่มสาระการเรียนรู้)</th>
                  <th class="py-2 px-2 border border-slate-300 w-20 text-center">น้ำหนัก/หน่วย</th>
                  <th class="py-2 px-2 border border-slate-300 w-24 text-center">คะแนน (เต็ม)</th>
                  <th class="py-2 px-2 border border-slate-300 w-16 text-center">ร้อยละ</th>
                  <th class="py-2 px-2 border border-slate-300 w-20 text-center">ระดับผลการเรียน</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="card.subjectRows.length === 0">
                  <td colspan="7" class="py-6 text-center text-slate-500 border border-slate-300">ยังไม่มีรายวิชาในห้องเรียนนี้</td>
                </tr>
                <tr v-for="(sub, idx) in card.subjectRows" :key="sub.id">
                  <td class="py-2 px-2 border border-slate-300 text-center">{{ idx + 1 }}</td>
                  <td class="py-2 px-2 border border-slate-300 text-center font-mono">{{ sub.code }}</td>
                  <td class="py-2 px-3 border border-slate-300 font-medium">{{ sub.name }}</td>
                  <td class="py-2 px-2 border border-slate-300 text-center">{{ Number(sub.credit).toFixed(1) }}</td>
                  <td class="py-2 px-2 border border-slate-300 text-center">
                    {{ sub.hasAnyScore ? `${sub.score} / ${sub.maxScore}` : '-' }}
                  </td>
                  <td class="py-2 px-2 border border-slate-300 text-center">
                    {{ sub.hasAnyScore ? `${sub.pct}%` : '-' }}
                  </td>
                  <td class="py-2 px-2 border border-slate-300 text-center font-bold">
                    {{ sub.hasAnyScore ? sub.grade : '-' }}
                  </td>
                </tr>
              </tbody>
              <tfoot class="bg-slate-50 font-bold">
                <tr>
                  <td colspan="6" class="py-2.5 px-3 text-right border border-slate-300">ผลการเรียนเฉลี่ยรวม (GPA)</td>
                  <td class="py-2.5 px-2 text-center border border-slate-300 text-indigo-700 text-sm">{{ card.gpa }}</td>
                </tr>
              </tfoot>
            </table>

            <div class="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-700">
              <div>
                <p class="mb-8">ลงชื่อ ....................................... ครูประจำชั้น</p>
                <p>( {{ classroomStore.selectedClassroom?.teacher_name || classroomStore.selectedClassroom?.homeroom_teacher_name || '.......................................' }} )</p>
              </div>
              <div>
                <p class="mb-8">ลงชื่อ ....................................... ผู้อำนวยการ</p>
                <p>( {{ schoolStore.directorName || '.......................................' }} )</p>
              </div>
            </div>

            <div class="text-right text-[11px] text-slate-500 pt-2">
              แบบ ปพ.6 • หน้า 2 / 4
            </div>
          </section>

          <!-- Page 3: Parts 2-4 - Reading/Thinking/Writing, 8 Desirable Traits, Activities -->
          <section class="report-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8 max-w-4xl mx-auto space-y-5">
            <div class="flex items-center justify-between border-b border-slate-300 pb-3 text-xs">
              <div>
                <p class="font-bold text-sm text-slate-900">ส่วนที่ 2–4 การประเมินสมรรถนะ คุณลักษณะฯ 8 ประการ และกิจกรรมพัฒนาผู้เรียน</p>
                <p class="text-slate-600">
                  นักเรียน: <strong>{{ card.student.prefix }}{{ card.student.first_name }} {{ card.student.last_name }}</strong>
                  • ชั้น {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
                </p>
              </div>
              <span class="px-2 py-0.5 border border-slate-800 rounded font-bold">ปพ.6</span>
            </div>

            <!-- Part 2: Reading, Thinking, Writing -->
            <div>
              <h3 class="text-xs font-bold text-slate-800 mb-1.5">ส่วนที่ 2 การประเมินการอ่าน คิดวิเคราะห์ และเขียน</h3>
              <table class="w-full text-xs border border-slate-300 border-collapse">
                <thead class="bg-slate-100">
                  <tr>
                    <th class="py-1.5 px-3 border border-slate-300 text-left">รายการประเมิน</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ดีเยี่ยม (3)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ดี (2)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ผ่าน (1)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-24 text-center">ไม่ผ่าน (0)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="py-2 px-3 border border-slate-300 font-medium">ผลการประเมินการอ่าน คิดวิเคราะห์ และเขียน</td>
                    <td class="py-2 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation.reading_thinking_writing) === 3 ? '✓' : '' }}</td>
                    <td class="py-2 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation.reading_thinking_writing) === 2 ? '✓' : '' }}</td>
                    <td class="py-2 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation.reading_thinking_writing) === 1 ? '✓' : '' }}</td>
                    <td class="py-2 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation.reading_thinking_writing) === 0 ? '✓' : '' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Part 3: 8 Desirable Characteristics -->
            <div>
              <h3 class="text-xs font-bold text-slate-800 mb-1.5">ส่วนที่ 3 การประเมินคุณลักษณะอันพึงประสงค์ 8 ประการ</h3>
              <table class="w-full text-xs border border-slate-300 border-collapse">
                <thead class="bg-slate-100">
                  <tr>
                    <th class="py-1.5 px-3 border border-slate-300 text-left">คุณลักษณะอันพึงประสงค์</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ดีเยี่ยม (3)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ดี (2)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-20 text-center">ผ่าน (1)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-24 text-center">ไม่ผ่าน (0)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="tr in traitItems" :key="tr.key">
                    <td class="py-1.5 px-3 border border-slate-300">{{ tr.label }}</td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation[tr.key]) === 3 ? '✓' : '' }}</td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation[tr.key]) === 2 ? '✓' : '' }}</td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation[tr.key]) === 1 ? '✓' : '' }}</td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">{{ Number(card.evaluation[tr.key]) === 0 ? '✓' : '' }}</td>
                  </tr>
                </tbody>
                <tfoot class="bg-slate-50 font-bold">
                  <tr>
                    <td class="py-2 px-3 border border-slate-300">สรุปผลการประเมินคุณลักษณะอันพึงประสงค์</td>
                    <td colspan="4" class="py-2 px-3 border border-slate-300 text-center text-indigo-700">
                      {{ levelLabels[card.evaluation.desirable_overall] || '-' }}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <!-- Part 4: Student Development Activities -->
            <div>
              <h3 class="text-xs font-bold text-slate-800 mb-1.5">ส่วนที่ 4 กิจกรรมพัฒนาผู้เรียน</h3>
              <table class="w-full text-xs border border-slate-300 border-collapse">
                <thead class="bg-slate-100">
                  <tr>
                    <th class="py-1.5 px-3 border border-slate-300 text-left">กิจกรรมพัฒนาผู้เรียน</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-24 text-center">ผ่าน (ผ)</th>
                    <th class="py-1.5 px-2 border border-slate-300 w-24 text-center">ไม่ผ่าน (มผ)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="act in activityItems" :key="act">
                    <td class="py-1.5 px-3 border border-slate-300">{{ act }}</td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">
                      {{ card.evaluation.activity_result === 'ผ' ? '✓' : '' }}
                    </td>
                    <td class="py-1.5 px-2 border border-slate-300 text-center font-bold">
                      {{ card.evaluation.activity_result !== 'ผ' ? '✓' : '' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="text-right text-[11px] text-slate-500 pt-1">
              แบบ ปพ.6 • หน้า 3 / 4
            </div>
          </section>

          <!-- Page 4: Teacher & Parent Comments + Official Signatures -->
          <section class="report-sheet bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8 max-w-4xl mx-auto space-y-6">
            <div class="flex items-center justify-between border-b border-slate-300 pb-3 text-xs">
              <div>
                <p class="font-bold text-sm text-slate-900">บันทึกความคิดเห็นและการลงนามรับรอง (ปพ.6)</p>
                <p class="text-slate-600">
                  นักเรียน: <strong>{{ card.student.prefix }}{{ card.student.first_name }} {{ card.student.last_name }}</strong>
                  • ชั้น {{ classroomStore.selectedClassroom?.grade_level }}/{{ classroomStore.selectedClassroom?.room_number }}
                  • ปีการศึกษา {{ classroomStore.selectedClassroom?.academic_year }}
                </p>
              </div>
              <span class="px-2 py-0.5 border border-slate-800 rounded font-bold">ปพ.6</span>
            </div>

            <div class="border border-slate-300 rounded-xl p-4 space-y-2">
              <h3 class="text-sm font-bold text-slate-800">ความคิดเห็นและข้อเสนอแนะของครูประจำชั้น</h3>
              <p class="text-sm text-slate-700 leading-relaxed min-h-[72px]">
                {{ card.evaluation.teacher_comment || 'ตั้งใจเรียน มีความรับผิดชอบ และปฏิบัติตามระเบียบของห้องเรียนได้ดี' }}
              </p>
            </div>

            <div class="border border-slate-300 rounded-xl p-4 space-y-4">
              <h3 class="text-sm font-bold text-slate-800">ความคิดเห็นของผู้ปกครอง</h3>
              <div class="space-y-5 pt-2">
                <div class="border-b border-dotted border-slate-400 h-5"></div>
                <div class="border-b border-dotted border-slate-400 h-5"></div>
                <div class="border-b border-dotted border-slate-400 h-5"></div>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-4 pt-6 text-center text-xs text-slate-700">
              <div class="border border-slate-200 rounded-xl p-4">
                <p class="font-bold text-slate-800 mb-10">ครูประจำชั้น</p>
                <p class="mb-2">ลงชื่อ .......................................</p>
                <p>( {{ classroomStore.selectedClassroom?.teacher_name || classroomStore.selectedClassroom?.homeroom_teacher_name || '.......................................' }} )</p>
                <p class="mt-2 text-[11px] text-slate-500">วันที่ ........ / ........ / ........</p>
              </div>
              <div class="border border-slate-200 rounded-xl p-4">
                <p class="font-bold text-slate-800 mb-10">ผู้อำนวยการสถานศึกษา</p>
                <p class="mb-2">ลงชื่อ .......................................</p>
                <p>( {{ schoolStore.directorName || '.......................................' }} )</p>
                <p class="mt-2 text-[11px] text-slate-500">วันที่ ........ / ........ / ........</p>
              </div>
              <div class="border border-slate-200 rounded-xl p-4">
                <p class="font-bold text-slate-800 mb-10">ผู้ปกครองรับทราบ</p>
                <p class="mb-2">ลงชื่อ .......................................</p>
                <p>( ....................................... )</p>
                <p class="mt-2 text-[11px] text-slate-500">วันที่ ........ / ........ / ........</p>
              </div>
            </div>

            <div class="text-right text-[11px] text-slate-500 pt-2">
              แบบ ปพ.6 • หน้า 4 / 4
            </div>
          </section>
        </template>

        <!-- OFFICIAL 1-PAGE PP.6 LAYOUT -->
        <section
          v-else
          class="report-sheet bg-white text-black rounded-2xl border border-slate-200 shadow-sm p-6 md:p-8 max-w-4xl mx-auto"
        >
          <!-- Title -->
          <div class="text-center mb-1">
            <h1 class="text-lg font-bold text-black">แบบรายงานผลพัฒนาคุณภาพผู้เรียนรายบุคคล ( ปพ.6 )</h1>
          </div>
          <div class="flex items-end justify-between text-xs mb-1.5 px-0.5">
            <div class="text-slate-800">
              <span class="font-semibold">{{ schoolName }}</span>
              • ชื่อ-สกุล: <strong>{{ card.student.prefix }}{{ card.student.first_name }} {{ card.student.last_name }}</strong>
              • รหัส: <span class="font-mono">{{ card.student.student_code }}</span>
              • เลขที่ {{ card.student.student_number }}
              • ปีการศึกษา {{ classroomStore.selectedClassroom?.academic_year }}
            </div>
            <div class="font-bold text-sm text-black shrink-0 ml-2">
              {{ classroomStore.selectedClassroom?.grade_level }}
            </div>
          </div>

          <!-- Main Official PP.6 Table -->
          <table class="w-full text-[11px] border border-black border-collapse mb-4">
            <thead class="bg-[#f8cbad] text-black font-bold text-center">
              <tr>
                <th rowspan="2" class="border border-black px-1 py-1 w-9 leading-tight">ลำดับ<br />ที่</th>
                <th rowspan="2" class="border border-black px-1.5 py-1 w-16">รหัสวิชา</th>
                <th rowspan="2" class="border border-black px-2 py-1">รายวิชา</th>
                <th rowspan="2" class="border border-black px-1.5 py-1 w-14">ประเภท</th>
                <th rowspan="2" class="border border-black px-1.5 py-1 w-16 leading-tight">น้ำหนัก<br />หน่วยกิต</th>
                <th colspan="2" class="border border-black px-1 py-0.5">ภาคเรียนที่ 1</th>
                <th colspan="2" class="border border-black px-1 py-0.5">ภาคเรียนที่ 2</th>
                <th colspan="2" class="border border-black px-1 py-0.5">ร้อยละคะแนนทั้งปี</th>
                <th rowspan="2" class="border border-black px-1 py-1 w-16 leading-tight">ระดับผล<br />การเรียน</th>
                <th rowspan="2" class="border border-black px-1.5 py-1 w-16">หมายเหตุ</th>
              </tr>
              <tr>
                <th class="border border-black px-1 py-0.5 w-9">เต็ม</th>
                <th class="border border-black px-1 py-0.5 w-9">ได้</th>
                <th class="border border-black px-1 py-0.5 w-9">เต็ม</th>
                <th class="border border-black px-1 py-0.5 w-9">ได้</th>
                <th class="border border-black px-1 py-0.5 w-9">เต็ม</th>
                <th class="border border-black px-1 py-0.5 w-9">ได้</th>
              </tr>
            </thead>
            <tbody>
              <!-- Subjects -->
              <tr v-for="(sub, idx) in card.subjectRows" :key="sub.id">
                <td class="border border-black px-1 py-1 text-center">{{ idx + 1 }}</td>
                <td class="border border-black px-1.5 py-1 text-center font-mono">{{ sub.code }}</td>
                <td class="border border-black px-2 py-1">{{ sub.name }}</td>
                <td class="border border-black px-1 py-1 text-center">{{ sub.subjectType }}</td>
                <td class="border border-black px-1 py-1 text-center">{{ sub.hours }} / {{ sub.credit }}</td>
                <!-- Term 1 -->
                <td class="border border-black px-1 py-1 text-center">{{ sub.term === 1 ? sub.maxScore : 100 }}</td>
                <td class="border border-black px-1 py-1 text-center">{{ sub.term === 1 && sub.hasAnyScore ? sub.score : '' }}</td>
                <!-- Term 2 -->
                <td class="border border-black px-1 py-1 text-center">{{ sub.term === 2 ? sub.maxScore : 100 }}</td>
                <td class="border border-black px-1 py-1 text-center">{{ sub.term === 2 && sub.hasAnyScore ? sub.score : '' }}</td>
                <!-- Yearly % -->
                <td class="border border-black px-1 py-1 text-center">100</td>
                <td class="border border-black px-1 py-1 text-center">{{ sub.hasAnyScore ? sub.pct : '' }}</td>
                <!-- Grade -->
                <td class="border border-black px-1 py-1 text-center font-bold">{{ sub.hasAnyScore ? sub.grade : '' }}</td>
                <td class="border border-black px-1 py-1 text-center"></td>
              </tr>

              <!-- 4 Standard Activity Rows -->
              <tr v-for="(act, aIdx) in card.officialActivities" :key="act.code">
                <td class="border border-black px-1 py-1 text-center">{{ card.subjectRows.length + aIdx + 1 }}</td>
                <td class="border border-black px-1.5 py-1 text-center font-mono">{{ act.code }}</td>
                <td class="border border-black px-2 py-1">{{ act.name }}</td>
                <td class="border border-black px-1 py-1 text-center">กิจกรรม</td>
                <td class="border border-black px-1 py-1 text-center">{{ act.hours }}</td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1"></td>
                <td class="border border-black px-1 py-1 text-center font-bold">{{ card.evaluation.activity_result }}</td>
                <td class="border border-black px-1 py-1"></td>
              </tr>

              <!-- Blank filler rows so total rows >= 17 like official template -->
              <tr
                v-for="blank in Math.max(0, 17 - (card.subjectRows.length + card.officialActivities.length))"
                :key="`b-${blank}`"
              >
                <td class="border border-black px-1 py-2.5">&nbsp;</td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
                <td class="border border-black px-1 py-2.5"></td>
              </tr>
            </tbody>
          </table>

          <!-- Bottom Summary & Signatures -->
          <div class="grid grid-cols-12 gap-6 items-start">
            <!-- Left: Summary & Evaluation Tables -->
            <div class="col-span-7">
              <table class="w-full text-xs border border-black border-collapse">
                <thead>
                  <tr class="bg-[#f8cbad] text-black font-bold text-center">
                    <th colspan="2" class="border border-black py-1 px-2">สรุปผลการประเมิน</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="border border-black py-1 px-2">จำนวนหน่วยกิต/น้ำหนักรายวิชาพื้นฐาน</td>
                    <td class="border border-black py-1 px-2 text-center w-24 font-semibold">
                      {{ card.basicCredits }} / {{ card.basicHours }}
                    </td>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">จำนวนหน่วยกิต/น้ำหนักรายวิชาเพิ่มเติม</td>
                    <td class="border border-black py-1 px-2 text-center font-semibold">
                      {{ card.extraCredits }} / {{ card.extraHours }}
                    </td>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">รวมหน่วยกิต/น้ำหนัก</td>
                    <td class="border border-black py-1 px-2 text-center font-semibold">
                      {{ card.totalAllCredits }} / {{ card.totalAllHours }}
                    </td>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">ระดับผลการเรียนเฉลี่ย</td>
                    <td class="border border-black py-1 px-2 text-center font-bold">{{ card.gpa }}</td>
                  </tr>
                  <tr class="bg-[#f8cbad] text-black font-bold text-center">
                    <th colspan="2" class="border border-black py-1 px-2">การประเมินคุณลักษณะ</th>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">คุณลักษณะอันพึงประสงค์ของสถานศึกษา</td>
                    <td class="border border-black py-1 px-2 text-center font-semibold">
                      {{ levelLabels[card.evaluation.desirable_overall] || '-' }}
                    </td>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">การอ่าน คิดวิเคราะห์และเขียน</td>
                    <td class="border border-black py-1 px-2 text-center font-semibold">
                      {{ levelLabels[card.evaluation.reading_thinking_writing] || '-' }}
                    </td>
                  </tr>
                  <tr>
                    <td class="border border-black py-1 px-2">กิจกรรมพัฒนาผู้เรียน</td>
                    <td class="border border-black py-1 px-2 text-center font-semibold">
                      {{ card.evaluation.activity_result === 'ผ' ? 'ผ่าน' : 'ไม่ผ่าน' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Right: 3 Stacked Signatures -->
            <div class="col-span-5 space-y-6 pt-3 text-center text-xs text-black">
              <div>
                <p>ลงชื่อ.........................................</p>
                <p class="mt-0.5">ครูที่ปรึกษา/ครูประจำชั้น</p>
              </div>
              <div>
                <p>ลงชื่อ.........................................</p>
                <p class="mt-0.5">ผู้อำนวยการ</p>
                <p v-if="schoolStore.directorName" class="mt-0.5">({{ schoolStore.directorName }})</p>
              </div>
              <div>
                <p>ลงชื่อ.........................................</p>
                <p class="mt-0.5">ผู้ปกครอง</p>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
