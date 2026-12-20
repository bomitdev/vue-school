<script setup>
import { ref, onMounted, watch } from 'vue'
import { useSchoolStore } from '../stores/school'
import { useThemeStore } from '../stores/theme'
import { useAuthStore } from '../stores/auth'
import {
  Settings,
  GraduationCap,
  Upload,
  Trash2,
  Save,
  CheckCircle2,
  Sun,
  Moon,
  UserCheck,
  Image as ImageIcon,
  Palette
} from 'lucide-vue-next'

const schoolStore = useSchoolStore()
const themeStore = useThemeStore()
const auth = useAuthStore()

const saving = ref(false)
const toastMsg = ref('')

const schoolForm = ref({
  school_name: schoolStore.schoolName,
  school_subtitle: schoolStore.schoolSubtitle,
  director_name: schoolStore.directorName,
  logo_data: schoolStore.logoData,
  login_illustration_data: schoolStore.loginIllustrationData,
  login_bg_data: schoolStore.loginBgData
})

function syncFormFromStore() {
  schoolForm.value = {
    school_name: schoolStore.schoolName,
    school_subtitle: schoolStore.schoolSubtitle,
    director_name: schoolStore.directorName,
    logo_data: schoolStore.logoData,
    login_illustration_data: schoolStore.loginIllustrationData,
    login_bg_data: schoolStore.loginBgData
  }
}

onMounted(async () => {
  if (!schoolStore.loaded) {
    await schoolStore.fetchSchool()
  }
  syncFormFromStore()
})

watch(
  () => [schoolStore.schoolName, schoolStore.schoolSubtitle, schoolStore.directorName, schoolStore.logoData, schoolStore.loginIllustrationData, schoolStore.loginBgData],
  () => {
    if (!saving.value) syncFormFromStore()
  }
)

function showToast(msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 3500)
}

function handleImageUpload(event, targetKey, maxDim = 256) {
  const file = event.target.files?.[0]
  if (!file) return
  if (!file.type.startsWith('image/')) {
    alert('กรุณาเลือกไฟล์รูปภาพ (PNG, JPG, WEBP, SVG)')
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    const rawDataUrl = reader.result
    if (file.type === 'image/svg+xml') {
      schoolForm.value[targetKey] = rawDataUrl
      return
    }
    const img = new Image()
    img.onload = () => {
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
      schoolForm.value[targetKey] = canvas.toDataURL('image/png')
    }
    img.src = rawDataUrl
  }
  reader.readAsDataURL(file)
}

async function handleSaveSchool() {
  saving.value = true
  try {
    await schoolStore.updateSchool(schoolForm.value)
    showToast('บันทึกข้อมูลโรงเรียนและโลโก้เรียบร้อยแล้ว')
  } catch (err) {
    alert(err.response?.data?.message || 'ไม่สามารถบันทึกข้อมูลโรงเรียนได้')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-6 max-w-4xl">
    <!-- Header -->
    <div>
      <h2 class="text-2xl font-bold text-slate-800 flex items-center gap-2.5">
        <Settings class="w-6 h-6 text-indigo-600" />
        <span>ตั้งค่าพื้นฐานระบบ</span>
      </h2>
      <p class="text-sm text-slate-500 mt-1">
        กำหนดชื่อโรงเรียน โลโก้ และรูปแบบการแสดงผล (แสดงผลบนแถบเมนู หน้าเข้าสู่ระบบ และหัวกระดาษพิมพ์ใบเกรด)
      </p>
    </div>

    <div
      v-if="toastMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2"
    >
      <CheckCircle2 class="w-5 h-5 text-emerald-600 shrink-0" />
      <span>{{ toastMsg }}</span>
    </div>

    <!-- Card 1: School Identity & Logo -->
    <form
      @submit.prevent="handleSaveSchool"
      class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5"
    >
      <div class="border-b border-slate-100 pb-3">
        <h3 class="text-base font-bold text-slate-800">ข้อมูลโรงเรียนและตราสัญลักษณ์ (โลโก้)</h3>
        <p class="text-xs text-slate-500 mt-0.5">รองรับไฟล์ PNG, JPG, WEBP หรือ SVG (แนะนำพื้นหลังโปร่งใส)</p>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center gap-5">
        <img
          v-if="schoolForm.logo_data"
          :src="schoolForm.logo_data"
          alt="ตัวอย่างโลโก้โรงเรียน"
          class="w-24 h-24 rounded-2xl object-contain bg-white border border-slate-200 p-1.5 shadow-xs shrink-0"
        />
        <div
          v-else
          class="w-24 h-24 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0"
        >
          <GraduationCap class="w-12 h-12" />
        </div>

        <div class="space-y-2.5">
          <div class="flex flex-wrap items-center gap-2.5">
            <label class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Upload class="w-4 h-4 text-indigo-600" />
              <span>อัปโหลดโลโก้โรงเรียน</span>
              <input type="file" accept="image/*" class="hidden" @change="(e) => handleImageUpload(e, 'logo_data', 256)" />
            </label>
            <button
              v-if="schoolForm.logo_data"
              type="button"
              @click="schoolForm.logo_data = null"
              class="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Trash2 class="w-4 h-4" />
              <span>ใช้ไอคอนเริ่มต้น</span>
            </button>
          </div>
          <p class="text-xs text-slate-500">
            ระบบจะปรับขนาดภาพให้อัตโนมัติ (ไม่เกิน 256×256 px) เพื่อความคมชัดและโหลดเร็ว
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อโรงเรียน</label>
          <input
            v-model="schoolForm.school_name"
            type="text"
            required
            placeholder="เช่น โรงเรียนบ้านสุขใจ"
            class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-slate-700 mb-1">ข้อความรอง / สังกัด</label>
          <input
            v-model="schoolForm.school_subtitle"
            type="text"
            placeholder="เช่น สำนักงานเขตพื้นที่การศึกษาประถมศึกษา..."
            class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <div class="md:col-span-2">
          <label class="block text-sm font-medium text-slate-700 mb-1">ชื่อผู้อำนวยการโรงเรียน</label>
          <input
            v-model="schoolForm.director_name"
            type="text"
            placeholder="เช่น นายสมชาย ใจดี (แสดงในช่องลงนามใบ ปพ.6)"
            class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
      </div>

      <div class="border-t border-slate-100 pt-5 space-y-4">
        <div>
          <h4 class="text-sm font-bold text-slate-800">ภาพประกอบหน้าเข้าสู่ระบบ (Login Illustration)</h4>
          <p class="text-xs text-slate-500 mt-0.5">แสดงทางฝั่งซ้ายของหน้าเข้าสู่ระบบ (รองรับ PNG, JPG, WEBP หรือ SVG)</p>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center gap-5">
          <img
            v-if="schoolForm.login_illustration_data"
            :src="schoolForm.login_illustration_data"
            alt="ตัวอย่างภาพประกอบหน้าเข้าสู่ระบบ"
            class="w-32 h-24 rounded-2xl object-contain bg-slate-50 border border-slate-200 p-1.5 shadow-xs shrink-0"
          />
          <div
            v-else
            class="w-32 h-24 rounded-2xl bg-sky-50 border border-sky-200 text-sky-700 flex flex-col items-center justify-center gap-1 shrink-0"
          >
            <ImageIcon class="w-7 h-7" />
            <span class="text-[11px] font-medium">ภาพเริ่มต้น</span>
          </div>

          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <label class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
                <Upload class="w-4 h-4 text-indigo-600" />
                <span>อัปโหลดภาพหน้า Login</span>
                <input type="file" accept="image/*" class="hidden" @change="(e) => handleImageUpload(e, 'login_illustration_data', 1200)" />
              </label>
              <button
                v-if="schoolForm.login_illustration_data"
                type="button"
                @click="schoolForm.login_illustration_data = null"
                class="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 class="w-4 h-4" />
                <span>ใช้ภาพเริ่มต้น</span>
              </button>
            </div>
            <p class="text-xs text-slate-500">
              ระบบจะปรับขนาดภาพให้อัตโนมัติ (ไม่เกิน 1200×1200 px) แนะนำภาพพื้นหลังโปร่งใสหรือสีขาว
            </p>
          </div>
        </div>
      </div>

      <div class="border-t border-slate-100 pt-5 space-y-4">
        <div>
          <h4 class="text-sm font-bold text-slate-800">ภาพพื้นหลังหน้าเข้าสู่ระบบ (Login Background)</h4>
          <p class="text-xs text-slate-500 mt-0.5">แสดงเต็มหน้าจอเป็นฉากหลังของหน้าเข้าสู่ระบบ (รองรับ PNG, JPG, WEBP)</p>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center gap-5">
          <img
            v-if="schoolForm.login_bg_data"
            :src="schoolForm.login_bg_data"
            alt="ตัวอย่างภาพพื้นหลังหน้าเข้าสู่ระบบ"
            class="w-32 h-24 rounded-2xl object-cover bg-slate-50 border border-slate-200 shadow-xs shrink-0"
          />
          <div
            v-else
            class="w-32 h-24 rounded-2xl bg-gradient-to-br from-slate-100 via-white to-violet-100 border border-slate-200 text-slate-500 flex flex-col items-center justify-center gap-1 shrink-0"
          >
            <ImageIcon class="w-7 h-7" />
            <span class="text-[11px] font-medium">พื้นหลังเริ่มต้น</span>
          </div>

          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <label class="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
                <Upload class="w-4 h-4 text-indigo-600" />
                <span>อัปโหลดภาพพื้นหลัง</span>
                <input type="file" accept="image/*" class="hidden" @change="(e) => handleImageUpload(e, 'login_bg_data', 1920)" />
              </label>
              <button
                v-if="schoolForm.login_bg_data"
                type="button"
                @click="schoolForm.login_bg_data = null"
                class="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 class="w-4 h-4" />
                <span>ใช้พื้นหลังเริ่มต้น</span>
              </button>
            </div>
            <p class="text-xs text-slate-500">
              ระบบจะปรับขนาดภาพให้อัตโนมัติ (ไม่เกิน 1920×1920 px) เพื่อความคมชัดเต็มหน้าจอ
            </p>
          </div>
        </div>
      </div>

      <div class="flex justify-end pt-2">
        <button
          type="submit"
          :disabled="saving"
          class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm disabled:opacity-60"
        >
          <Save class="w-4 h-4" />
          <span>{{ saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าโรงเรียน' }}</span>
        </button>
      </div>
    </form>

    <!-- Card 2: Appearance (Light/Dark + Color Theme) & Account Info -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 class="text-base font-bold text-slate-800 flex items-center gap-2">
            <Palette class="w-4 h-4 text-indigo-600" />
            <span>ธีมสีและโหมดการแสดงผล (Theme)</span>
          </h3>
          <p class="text-xs text-slate-500 mt-0.5">
            ปัจจุบัน: {{ themeStore.isDark ? 'โหมดมืด (Dark Mode)' : 'โหมดสว่าง (Light Mode)' }}
          </p>
        </div>
        <button
          type="button"
          @click="themeStore.toggleTheme()"
          class="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 shrink-0 self-start sm:self-auto"
        >
          <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
          <Moon v-else class="w-4 h-4 text-indigo-600" />
          <span>{{ themeStore.isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด' }}</span>
        </button>
      </div>

      <div>
        <p class="text-xs font-semibold text-slate-600 mb-2.5">เลือกโทนสีหลักของระบบ</p>
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
          <button
            v-for="preset in themeStore.presets"
            :key="preset.id"
            type="button"
            @click="themeStore.applyColorTheme(preset.id)"
            class="px-3 py-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5"
            :class="themeStore.colorTheme === preset.id
              ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-500/20'
              : 'border-slate-200 bg-white hover:border-slate-300'"
          >
            <span
              class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center shadow-xs"
              :style="{ backgroundColor: preset.swatch }"
            >
              <CheckCircle2 v-if="themeStore.colorTheme === preset.id" class="w-3.5 h-3.5 text-white" />
            </span>
            <span class="text-xs font-semibold text-slate-700 truncate">{{ preset.name }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Card 3: Account Info -->
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex items-center gap-3.5">
      <div class="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
        <UserCheck class="w-5 h-5" />
      </div>
      <div class="min-w-0">
        <h3 class="text-sm font-bold text-slate-800 truncate">
          {{ auth.teacher?.full_name || '-' }}
        </h3>
        <p class="text-xs text-slate-500 truncate">
          {{ auth.teacher?.position_title || 'ครูผู้สอน' }}
          • {{ auth.isAdmin ? 'ผู้ดูแลระบบ (Admin)' : 'ครูผู้ใช้งาน' }}
        </p>
      </div>
    </div>
  </div>
</template>
