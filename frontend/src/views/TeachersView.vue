<script setup>
import { ref, computed, onMounted } from 'vue'
import http from '../api/http'
import { useAuthStore } from '../stores/auth'
import {
  UserCog,
  UserPlus,
  ShieldCheck,
  Pencil,
  Trash2,
  Wifi,
  Copy,
  CheckCircle2,
  KeyRound,
  UserCheck,
  Clock
} from 'lucide-vue-next'

const auth = useAuthStore()

const teachers = ref([])
const networkUrls = ref([])
const loading = ref(false)
const toastMsg = ref('')

const pendingTeachers = computed(() =>
  teachers.value.filter((t) => t.approval_status === 'pending')
)

// Modal: Self Profile
const showProfileModal = ref(false)
const profileForm = ref({
  full_name: '',
  position_title: '',
  new_password: ''
})

// Modal: Admin Add/Edit Teacher
const showTeacherModal = ref(false)
const editingTeacherId = ref(null)
const teacherForm = ref({
  username: '',
  full_name: '',
  position_title: 'ครูผู้สอน',
  role: 'teacher',
  approval_status: 'approved',
  password: '',
  new_password: ''
})

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3200)
}

async function fetchTeachers() {
  loading.value = true
  try {
    const [teacherRes, dashRes] = await Promise.all([
      http.get('/teachers'),
      http.get('/dashboard/summary')
    ])
    teachers.value = teacherRes.data
    networkUrls.value = dashRes.data.networkUrls || []
    auth.pendingTeacherCount = teachers.value.filter((t) => t.approval_status === 'pending').length
  } finally {
    loading.value = false
  }
}

onMounted(fetchTeachers)

function copyUrl(url) {
  navigator.clipboard?.writeText(url)
  showToast(`คัดลอกลิงก์ ${url} สำหรับส่งให้คุณครูท่านอื่นแล้ว!`)
}

async function handleApproveTeacher(t) {
  try {
    await http.post(`/teachers/${t.id}/approve`)
    showToast(`อนุมัติบัญชีของ "${t.full_name}" ให้เข้าใช้งานได้เรียบร้อยแล้ว!`)
    await fetchTeachers()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถอนุมัติบัญชีได้')
  }
}

function openMyProfile() {
  profileForm.value = {
    full_name: auth.teacher?.full_name || '',
    position_title: auth.teacher?.position_title || '',
    new_password: ''
  }
  showProfileModal.value = true
}

async function handleSaveMyProfile() {
  try {
    await auth.updateProfile(profileForm.value)
    showProfileModal.value = false
    showToast('อัปเดตข้อมูลส่วนตัวเรียบร้อยแล้ว')
    await fetchTeachers()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถอัปเดตข้อมูลส่วนตัวได้')
  }
}

function openAddTeacher() {
  editingTeacherId.value = null
  teacherForm.value = {
    username: '',
    full_name: '',
    position_title: 'ครูผู้สอน',
    role: 'teacher',
    approval_status: 'approved',
    password: '',
    new_password: ''
  }
  showTeacherModal.value = true
}

function openEditTeacher(t) {
  editingTeacherId.value = t.id
  teacherForm.value = {
    username: t.username,
    full_name: t.full_name,
    position_title: t.position_title || '',
    role: t.role,
    approval_status: t.approval_status || (Number(t.is_active) === 1 ? 'approved' : 'suspended'),
    password: '',
    new_password: ''
  }
  showTeacherModal.value = true
}

async function handleSaveTeacher() {
  try {
    if (editingTeacherId.value) {
      await http.put(`/teachers/${editingTeacherId.value}`, teacherForm.value)
      if (editingTeacherId.value === auth.teacher?.id) {
        await auth.fetchMe()
      }
      showToast('อัปเดตข้อมูลบัญชีคุณครูเรียบร้อยแล้ว')
    } else {
      await http.post('/teachers', teacherForm.value)
      showToast('สร้างและอนุมัติบัญชีคุณครูท่านใหม่เรียบร้อยแล้ว')
    }
    showTeacherModal.value = false
    await fetchTeachers()
  } catch (err) {
    alert(err.response?.data?.message || 'บันทึกข้อมูลไม่สำเร็จ')
  }
}

async function handleDeleteTeacher(t, isReject = false) {
  const msg = isReject
    ? `ต้องการปฏิเสธและลบคำขอสมัครของ "${t.full_name}" (${t.username}) ใช่หรือไม่?`
    : `ต้องการลบบัญชีของ "${t.full_name}" (${t.username}) ใช่หรือไม่?`
  if (!confirm(msg)) return
  try {
    await http.delete(`/teachers/${t.id}`)
    showToast(isReject ? 'ปฏิเสธและลบคำขอสมัครแล้ว' : 'ลบบัญชีคุณครูแล้ว')
    await fetchTeachers()
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถลบบัญชีได้')
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-slate-800">คณะครูและการอนุมัติสิทธิ์ใช้งาน</h2>
        <p class="text-sm text-slate-500">
          คุณครูที่สมัครสมาชิกใหม่ต้องได้รับอนุมัติจากผู้ดูแลระบบ (Admin) ก่อนจึงจะเข้าสู่ระบบได้
        </p>
      </div>

      <div class="flex flex-wrap gap-2.5">
        <button
          @click="openMyProfile"
          class="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm flex items-center gap-2"
        >
          <KeyRound class="w-4 h-4 text-indigo-600" />
          <span>แก้ไขข้อมูล / รหัสผ่านของฉัน</span>
        </button>

        <button
          v-if="auth.isAdmin"
          @click="openAddTeacher"
          class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2 shadow-sm"
        >
          <UserPlus class="w-4 h-4" />
          <span>เพิ่มบัญชีคุณครู (อนุมัติทันที)</span>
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

    <!-- PENDING APPROVALS BOX (Admin Only) -->
    <div
      v-if="auth.isAdmin && pendingTeachers.length > 0"
      class="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-5 space-y-3 shadow-xs"
    >
      <div class="flex items-center gap-2 text-amber-900">
        <Clock class="w-5 h-5 text-amber-600" />
        <h3 class="font-bold text-base">
          คำขอสมัครสมาชิกใหม่ รอการอนุมัติ ({{ pendingTeachers.length }} ท่าน)
        </h3>
      </div>

      <div class="divide-y divide-amber-200/70 bg-white rounded-xl border border-amber-200 overflow-hidden">
        <div
          v-for="pt in pendingTeachers"
          :key="pt.id"
          class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div>
            <p class="font-bold text-slate-800">
              {{ pt.full_name }}
              <span class="font-mono text-xs text-slate-500 font-normal ml-1">(@{{ pt.username }})</span>
            </p>
            <p class="text-xs text-slate-500">
              ตำแหน่งที่ระบุ: {{ pt.position_title || '-' }} • สมัครเมื่อ {{ pt.created_at }}
            </p>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              @click="handleApproveTeacher(pt)"
              class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs"
            >
              <UserCheck class="w-4 h-4" />
              <span>อนุมัติให้เข้าใช้งาน</span>
            </button>
            <button
              @click="handleDeleteTeacher(pt, true)"
              class="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
            >
              ไม่อนุมัติ
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Wi-Fi / LAN Sharing Card -->
    <div class="bg-gradient-to-r from-sky-50 to-indigo-50 border border-indigo-200/80 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-start gap-3.5">
        <div class="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <Wifi class="w-6 h-6" />
        </div>
        <div>
          <h3 class="font-bold text-slate-800">ลิงก์ให้คุณครูท่านอื่นเข้าใช้งานผ่าน Wi-Fi / LAN เดียวกัน</h3>
          <p class="text-xs text-slate-600 mt-0.5">
            ส่งลิงก์ด้านล่างให้คุณครูในโรงเรียนเปิดเพื่อกดสมัครบัญชีใหม่ จากนั้น Admin กดอนุมัติในหน้านี้ได้เลยครับ
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div
          v-for="net in networkUrls.filter(n => n.isPrimary)"
          :key="net.url"
          class="flex items-center gap-2 bg-white border border-indigo-200 rounded-xl px-3.5 py-2 shadow-2xs"
        >
          <code class="text-sm font-bold text-indigo-700">{{ net.url }}</code>
          <button
            @click="copyUrl(net.url)"
            class="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center gap-1"
          >
            <Copy class="w-3.5 h-3.5" />
            <span>คัดลอก</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Teachers Table -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div class="p-4 md:px-6 border-b border-slate-100 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UserCog class="w-5 h-5 text-indigo-600" />
          <h3 class="font-bold text-slate-800">รายชื่อคุณครูทั้งหมดในระบบ ({{ teachers.length }} ท่าน)</h3>
        </div>
      </div>

      <div v-if="loading" class="p-8 text-center text-slate-500 text-sm">กำลังโหลดรายชื่อคุณครู...</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th class="py-3 px-4">ชื่อ - นามสกุล</th>
              <th class="py-3 px-4">ชื่อผู้ใช้ (Username)</th>
              <th class="py-3 px-4">ตำแหน่ง / หน้าที่</th>
              <th class="py-3 px-4">ห้องประจำชั้น</th>
              <th class="py-3 px-4 text-center">สิทธิ์การใช้งาน</th>
              <th class="py-3 px-4 text-center">สถานะการอนุมัติ</th>
              <th v-if="auth.isAdmin" class="py-3 px-4 text-center w-36">จัดการ</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="t in teachers" :key="t.id" class="hover:bg-slate-50/70">
              <td class="py-3 px-4 font-semibold text-slate-800">
                {{ t.full_name }}
                <span
                  v-if="t.id === auth.teacher?.id"
                  class="ml-1.5 text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold"
                >
                  คุณ
                </span>
              </td>
              <td class="py-3 px-4 font-mono text-slate-600">{{ t.username }}</td>
              <td class="py-3 px-4 text-slate-600">{{ t.position_title || '-' }}</td>
              <td class="py-3 px-4 text-slate-600">
                <span v-if="t.homeroom_list" class="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-medium text-xs">
                  {{ t.homeroom_list }}
                </span>
                <span v-else class="text-slate-400 text-xs">-</span>
              </td>
              <td class="py-3 px-4 text-center">
                <span
                  v-if="t.role === 'admin'"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800"
                >
                  <ShieldCheck class="w-3.5 h-3.5" /> Admin
                </span>
                <span
                  v-else
                  class="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700"
                >
                  ครูผู้สอน
                </span>
              </td>
              <td class="py-3 px-4 text-center">
                <span
                  v-if="t.approval_status === 'pending'"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800"
                >
                  <Clock class="w-3.5 h-3.5" /> รออนุมัติ
                </span>
                <span
                  v-else-if="t.approval_status === 'approved' && Number(t.is_active) === 1"
                  class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700"
                >
                  อนุมัติแล้ว
                </span>
                <span
                  v-else
                  class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700"
                >
                  ระงับชั่วคราว
                </span>
              </td>
              <td v-if="auth.isAdmin" class="py-3 px-4 text-center">
                <div class="flex items-center justify-center gap-1.5">
                  <button
                    v-if="t.approval_status === 'pending'"
                    @click="handleApproveTeacher(t)"
                    class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    title="อนุมัติให้เข้าใช้งาน"
                  >
                    อนุมัติ
                  </button>
                  <button
                    @click="openEditTeacher(t)"
                    class="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                    title="แก้ไข / รีเซ็ตรหัสผ่าน"
                  >
                    <Pencil class="w-4 h-4" />
                  </button>
                  <button
                    v-if="t.id !== auth.teacher?.id"
                    @click="handleDeleteTeacher(t)"
                    class="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                    title="ลบบัญชี"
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

    <!-- Modal: Edit My Profile -->
    <div v-if="showProfileModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
        <h3 class="text-lg font-bold text-slate-800 mb-4">แก้ไขข้อมูลส่วนตัวของฉัน</h3>
        <form @submit.prevent="handleSaveMyProfile" class="space-y-3.5">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อ - นามสกุล</label>
            <input
              v-model="profileForm.full_name"
              type="text"
              required
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ตำแหน่ง / หน้าที่</label>
            <input
              v-model="profileForm.position_title"
              type="text"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">
              เปลี่ยนรหัสผ่านใหม่ <span class="text-xs text-slate-400">(เว้นว่างไว้หากไม่ต้องการเปลี่ยน)</span>
            </label>
            <input
              v-model="profileForm.new_password"
              type="password"
              placeholder="กรอกรหัสผ่านใหม่ (อย่างน้อย 4 ตัวอักษร)"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div class="flex justify-end gap-2 pt-3">
            <button
              type="button"
              @click="showProfileModal = false"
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

    <!-- Modal: Admin Add / Edit Teacher -->
    <div v-if="showTeacherModal" class="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
        <h3 class="text-lg font-bold text-slate-800 mb-4">
          {{ editingTeacherId ? 'แก้ไขบัญชีคุณครู / รีเซ็ตรหัสผ่าน' : 'เพิ่มบัญชีคุณครูใหม่ (อนุมัติทันที)' }}
        </h3>
        <form @submit.prevent="handleSaveTeacher" class="space-y-3.5">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อผู้ใช้ (Username)</label>
            <input
              v-model="teacherForm.username"
              type="text"
              required
              :disabled="Boolean(editingTeacherId)"
              placeholder="เช่น kru_sompong"
              class="w-full border border-slate-300 disabled:bg-slate-100 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อ - นามสกุลคุณครู</label>
            <input
              v-model="teacherForm.full_name"
              type="text"
              required
              placeholder="เช่น ครูสมพงษ์ รักเรียน"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">ตำแหน่ง / หน้าที่</label>
            <input
              v-model="teacherForm.position_title"
              type="text"
              placeholder="เช่น ครูประจำชั้น ป.3/1"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-slate-700 mb-1">สิทธิ์ในระบบ</label>
              <select v-model="teacherForm.role" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option value="teacher">ครูผู้สอนทั่วไป</option>
                <option value="admin">ผู้ดูแลระบบ (Admin)</option>
              </select>
            </div>
            <div v-if="editingTeacherId">
              <label class="block text-sm font-medium text-slate-700 mb-1">สถานะการอนุมัติ</label>
              <select v-model="teacherForm.approval_status" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
                <option value="approved">อนุมัติแล้ว (ใช้งานได้)</option>
                <option value="pending">รออนุมัติ</option>
                <option value="suspended">ระงับชั่วคราว</option>
              </select>
            </div>
          </div>

          <div v-if="!editingTeacherId">
            <label class="block text-sm font-medium text-slate-700 mb-1">ตั้งรหัสผ่านเริ่มต้น</label>
            <input
              v-model="teacherForm.password"
              type="password"
              required
              minlength="4"
              placeholder="อย่างน้อย 4 ตัวอักษร (เช่น 123456)"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div v-else>
            <label class="block text-sm font-medium text-slate-700 mb-1">
              รีเซ็ตรหัสผ่านใหม่ <span class="text-xs text-slate-400">(เว้นว่างหากไม่เปลี่ยน)</span>
            </label>
            <input
              v-model="teacherForm.new_password"
              type="password"
              placeholder="กรอกรหัสผ่านใหม่ให้คุณครูท่านนี้"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div class="flex justify-end gap-2 pt-3">
            <button
              type="button"
              @click="showTeacherModal = false"
              class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              บันทึกบัญชีครู
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
