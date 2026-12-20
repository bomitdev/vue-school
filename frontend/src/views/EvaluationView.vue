<script setup>
import { ref, watch, onMounted } from 'vue'
import * as XLSX from 'xlsx'
import http from '../api/http'
import { useClassroomStore } from '../stores/classroom'
import { Sparkles, Save, Download, CheckCircle2, SlidersHorizontal } from 'lucide-vue-next'

const classroomStore = useClassroomStore()

const detailedMode = ref(false) // false = โหมดประเมินไว, true = โหมดละเอียดครบ 8 ข้อ
const classroomInfo = ref(null)
const lastRecordedBy = ref('')
const rows = ref([])
const loading = ref(false)
const saving = ref(false)
const toastMsg = ref('')

const traitColumns = [
  { key: 'c1_nation', short: '1. รักชาติฯ' },
  { key: 'c2_honesty', short: '2. ซื่อสัตย์' },
  { key: 'c3_discipline', short: '3. มีวินัย' },
  { key: 'c4_learning', short: '4. ใฝ่เรียนรู้' },
  { key: 'c5_sufficiency', short: '5. พอเพียง' },
  { key: 'c6_commitment', short: '6. มุ่งมั่นงาน' },
  { key: 'c7_thai_identity', short: '7. รักไทย' },
  { key: 'c8_public_mind', short: '8. จิตสาธารณะ' }
]

const levelLabels = {
  3: '3 (ดีเยี่ยม)',
  2: '2 (ดี)',
  1: '1 (ผ่าน)',
  0: '0 (ไม่ผ่าน)'
}

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3000)
}

function computeOverall(stu) {
  const vals = traitColumns.map((t) => Number(stu[t.key] ?? 3))
  if (vals.some((v) => v === 0)) return 0
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length
  return Math.round(avg)
}

function setQuickCharacter(stu, val) {
  const num = Number(val)
  for (const t of traitColumns) {
    stu[t.key] = num
  }
  stu.desirable_overall = num
}

function setAllRoomExcellent() {
  for (const stu of rows.value) {
    stu.reading_thinking_writing = 3
    setQuickCharacter(stu, 3)
    stu.activity_result = 'ผ'
  }
  showToast('ตั้งค่าระดับ 3 (ดีเยี่ยม) ทั้งห้องแล้ว ปรับแก้เฉพาะรายบุคคลได้เลยครับ')
}

async function fetchEvaluations() {
  if (!classroomStore.selectedClassroomId) return
  loading.value = true
  try {
    const { data } = await http.get('/evaluations', {
      params: { classroom_id: classroomStore.selectedClassroomId }
    })
    classroomInfo.value = data.classroom
    lastRecordedBy.value = data.last_recorded_by || ''
    rows.value = data.students
  } finally {
    loading.value = false
  }
}

watch(() => classroomStore.selectedClassroomId, fetchEvaluations)
onMounted(fetchEvaluations)

async function saveEvaluations() {
  if (rows.value.length === 0) return
  saving.value = true
  try {
    await http.post('/evaluations/bulk', {
      academic_year: classroomInfo.value?.academic_year || 2569,
      records: rows.value.map((r) => ({
        ...r,
        desirable_overall: computeOverall(r)
      }))
    })
    showToast('บันทึกผลประเมินคุณลักษณะและพัฒนาการเรียบร้อยแล้ว!')
    await fetchEvaluations()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกผลประเมินได้')
  } finally {
    saving.value = false
  }
}

function exportEvaluationExcel() {
  const room = classroomStore.selectedClassroom
  const roomName = room ? `${room.grade_level}-${room.room_number}` : 'classroom'
  const data = rows.value.map((r) => ({
    'เลขที่': r.student_number,
    'รหัสนักเรียน': r.student_code,
    'ชื่อ-นามสกุล': `${r.prefix}${r.first_name} ${r.last_name}`,
    'อ่าน คิดวิเคราะห์ เขียน': levelLabels[r.reading_thinking_writing],
    '1.รักชาติ ศาสน์ กษัตริย์': r.c1_nation,
    '2.ซื่อสัตย์สุจริต': r.c2_honesty,
    '3.มีวินัย': r.c3_discipline,
    '4.ใฝ่เรียนรู้': r.c4_learning,
    '5.อยู่อย่างพอเพียง': r.c5_sufficiency,
    '6.มุ่งมั่นในการทำงาน': r.c6_commitment,
    '7.รักความเป็นไทย': r.c7_thai_identity,
    '8.มีจิตสาธารณะ': r.c8_public_mind,
    'สรุปคุณลักษณะอันพึงประสงค์': levelLabels[computeOverall(r)],
    'กิจกรรมพัฒนาผู้เรียน': r.activity_result,
    'ความคิดเห็นครูประจำชั้น': r.teacher_comment
  }))

  const ws = XLSX.utils.json_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'คุณลักษณะ_ปพ5')
  XLSX.writeFile(wb, `ประเมินคุณลักษณะ_${roomName}.xlsx`)
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800">
          ประเมินคุณลักษณะอันพึงประสงค์ & พัฒนาการผู้เรียน
          <span v-if="classroomStore.selectedClassroom" class="text-indigo-600">
            ({{ classroomStore.selectedClassroom.grade_level }}/{{ classroomStore.selectedClassroom.room_number }})
          </span>
        </h2>
        <p class="text-sm text-slate-500">
          ระดับคุณภาพ: <strong>3 = ดีเยี่ยม</strong>, <strong>2 = ดี</strong>, <strong>1 = ผ่าน</strong>, <strong>0 = ไม่ผ่าน</strong> (รองรับทั้งโหมดประเมินไวและโหมดละเอียด 8 ข้อตาม ปพ.5)
        </p>
      </div>

      <button
        @click="detailedMode = !detailedMode"
        class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-2 self-start"
      >
        <SlidersHorizontal class="w-4 h-4 text-indigo-600" />
        <span>{{ detailedMode ? 'สลับเป็นโหมดประเมินไว' : 'สลับเป็นโหมดละเอียดครบ 8 ข้อ' }}</span>
      </button>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2"
    >
      <CheckCircle2 class="w-5 h-5 text-emerald-600" />
      <span>{{ toastMsg }}</span>
    </div>

    <!-- Action Bar -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <button
          @click="setAllRoomExcellent"
          class="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-sm font-semibold flex items-center gap-2"
        >
          <Sparkles class="w-4 h-4 text-amber-600" />
          <span>ให้ระดับ 3 (ดีเยี่ยม) ทั้งห้องในคลิกเดียว</span>
        </button>
        <span v-if="lastRecordedBy" class="text-xs text-emerald-700 font-medium">
          บันทึกล่าสุดโดย: <strong>{{ lastRecordedBy }}</strong>
        </span>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="exportEvaluationExcel"
          :disabled="rows.length === 0"
          class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-1.5"
        >
          <Download class="w-4 h-4" />
          <span>Export Excel</span>
        </button>
        <button
          @click="saveEvaluations"
          :disabled="saving || rows.length === 0"
          class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 shadow-sm"
        >
          <Save class="w-4 h-4" />
          <span>{{ saving ? 'กำลังบันทึก...' : 'บันทึกผลการประเมิน' }}</span>
        </button>
      </div>
    </div>

    <!-- Table -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div v-if="loading" class="p-8 text-center text-slate-500 text-sm">กำลังโหลดข้อมูล...</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm text-left border-collapse">
          <thead class="bg-slate-50 text-slate-700 border-b border-slate-200">
            <tr>
              <th class="py-3 px-3 text-center w-14">เลขที่</th>
              <th class="py-3 px-4 min-w-[190px]">ชื่อ - นามสกุล</th>
              <th class="py-3 px-3 text-center min-w-[140px]">อ่าน คิดวิเคราะห์ เขียน</th>

              <!-- Quick Mode: Single column sets all 8 traits -->
              <th v-if="!detailedMode" class="py-3 px-3 text-center min-w-[160px]">
                คุณลักษณะอันพึงประสงค์ (ภาพรวม)
              </th>

              <!-- Detailed Mode: All 8 traits + auto summary -->
              <template v-else>
                <th
                  v-for="t in traitColumns"
                  :key="t.key"
                  class="py-3 px-2 text-center text-xs min-w-[92px]"
                >
                  {{ t.short }}
                </th>
                <th class="py-3 px-3 text-center bg-indigo-50/60 text-indigo-900 font-bold">
                  สรุปรวม
                </th>
              </template>

              <th class="py-3 px-3 text-center w-28">กิจกรรมฯ</th>
              <th class="py-3 px-4 min-w-[220px]">ความเห็นครูประจำชั้น (สมุดพก)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="stu in rows" :key="stu.student_id" class="hover:bg-slate-50/70">
              <td class="py-2.5 px-3 text-center font-bold">{{ stu.student_number }}</td>
              <td class="py-2.5 px-4 font-medium text-slate-800">
                {{ stu.prefix }}{{ stu.first_name }} {{ stu.last_name }}
              </td>

              <!-- Reading, Thinking, Writing -->
              <td class="py-2 px-3 text-center">
                <select
                  v-model.number="stu.reading_thinking_writing"
                  class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
                >
                  <option :value="3">3 (ดีเยี่ยม)</option>
                  <option :value="2">2 (ดี)</option>
                  <option :value="1">1 (ผ่าน)</option>
                  <option :value="0">0 (ไม่ผ่าน)</option>
                </select>
              </td>

              <!-- Quick Mode -->
              <td v-if="!detailedMode" class="py-2 px-3 text-center">
                <select
                  :value="computeOverall(stu)"
                  @change="setQuickCharacter(stu, $event.target.value)"
                  class="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
                >
                  <option :value="3">3 (ดีเยี่ยม)</option>
                  <option :value="2">2 (ดี)</option>
                  <option :value="1">1 (ผ่าน)</option>
                  <option :value="0">0 (ไม่ผ่าน)</option>
                </select>
              </td>

              <!-- Detailed 8 Traits Mode -->
              <template v-else>
                <td v-for="t in traitColumns" :key="t.key" class="py-2 px-1.5 text-center">
                  <select
                    v-model.number="stu[t.key]"
                    class="border border-slate-200 rounded-lg px-1.5 py-1 text-xs font-semibold bg-white"
                  >
                    <option :value="3">3</option>
                    <option :value="2">2</option>
                    <option :value="1">1</option>
                    <option :value="0">0</option>
                  </select>
                </td>
                <td class="py-2 px-3 text-center bg-indigo-50/30 font-bold text-indigo-800 text-xs">
                  {{ levelLabels[computeOverall(stu)] }}
                </td>
              </template>

              <!-- Activity -->
              <td class="py-2 px-3 text-center">
                <select
                  v-model="stu.activity_result"
                  class="border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold"
                  :class="stu.activity_result === 'ผ' ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50'"
                >
                  <option value="ผ">ผ (ผ่าน)</option>
                  <option value="มผ">มผ</option>
                </select>
              </td>

              <!-- Teacher Comment -->
              <td class="py-2 px-4">
                <input
                  v-model="stu.teacher_comment"
                  type="text"
                  placeholder="เช่น ตั้งใจเรียน มีน้ำใจช่วยเหลือเพื่อน"
                  class="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
