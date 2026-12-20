<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useThemeStore } from '../stores/theme'
import { useSchoolStore } from '../stores/school'
import {
  GraduationCap,
  Lock,
  User,
  BadgeCheck,
  Briefcase,
  Clock,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Circle,
  ArrowRight
} from 'lucide-vue-next'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const themeStore = useThemeStore()
const schoolStore = useSchoolStore()

onMounted(() => {
  schoolStore.fetchSchool()
  if (route.query.reason === 'idle') {
    idleNotice.value = 'ระบบออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน 15 นาที กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
  }
})

const mode = ref('login') // 'login' | 'register'
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const showRegPassword = ref(false)
const showForgotHint = ref(false)

const regForm = ref({
  full_name: '',
  position_title: 'ครูผู้สอน',
  username: '',
  password: '',
  confirm_password: ''
})

const loading = ref(false)
const errorMsg = ref('')
const pendingNotice = ref('')
const idleNotice = ref('')

const passwordRules = computed(() => {
  const pw = regForm.value.password || ''
  return [
    { key: 'length', label: 'อย่างน้อย 8 ตัวอักษร', met: pw.length >= 8 },
    { key: 'upper', label: 'ตัวพิมพ์ใหญ่ (A-Z) อย่างน้อย 1 ตัว', met: /[A-Z]/.test(pw) },
    { key: 'lower', label: 'ตัวพิมพ์เล็ก (a-z) อย่างน้อย 1 ตัว', met: /[a-z]/.test(pw) },
    { key: 'number', label: 'ตัวเลข (0-9) อย่างน้อย 1 ตัว', met: /[0-9]/.test(pw) },
    { key: 'special', label: 'อักขระพิเศษ (!@#$%...) อย่างน้อย 1 ตัว', met: /[^A-Za-z0-9\s]/.test(pw) }
  ]
})

const isPasswordValid = computed(() => passwordRules.value.every((r) => r.met))

function switchMode(nextMode) {
  mode.value = nextMode
  errorMsg.value = ''
  showForgotHint.value = false
  if (nextMode === 'register') {
    pendingNotice.value = ''
  }
}

async function handleLogin() {
  errorMsg.value = ''
  pendingNotice.value = ''
  loading.value = true
  try {
    await auth.login(username.value, password.value)
    router.push('/')
  } catch (err) {
    if (err.response?.data?.code === 'PENDING_APPROVAL') {
      pendingNotice.value = err.response.data.message
    } else {
      errorMsg.value = err.response?.data?.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้'
    }
  } finally {
    loading.value = false
  }
}

async function handleRegister() {
  errorMsg.value = ''
  pendingNotice.value = ''
  if (!isPasswordValid.value) {
    errorMsg.value = 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และมีตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก ตัวเลข และอักขระพิเศษ อย่างน้อยอย่างละ 1 ตัว'
    return
  }
  if (regForm.value.password !== regForm.value.confirm_password) {
    errorMsg.value = 'รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน'
    return
  }
  loading.value = true
  try {
    const res = await auth.register({
      full_name: regForm.value.full_name,
      position_title: regForm.value.position_title,
      username: regForm.value.username,
      password: regForm.value.password
    })

    if (res.pending_approval) {
      username.value = regForm.value.username
      password.value = ''
      regForm.value = {
        full_name: '',
        position_title: 'ครูผู้สอน',
        username: '',
        password: '',
        confirm_password: ''
      }
      mode.value = 'login'
      pendingNotice.value = res.message
    } else {
      router.push('/')
    }
  } catch (err) {
    errorMsg.value = err.response?.data?.message || 'ไม่สามารถสมัครบัญชีได้'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-white to-violet-50/60 dark:from-slate-950 dark:via-slate-950 dark:to-indigo-950/40 flex flex-col justify-between relative overflow-hidden">
    <!-- Custom Login Background Image -->
    <template v-if="schoolStore.loginBgData">
      <img
        :src="schoolStore.loginBgData"
        alt="ภาพพื้นหลังหน้าเข้าสู่ระบบ"
        class="pointer-events-none fixed inset-0 w-full h-full object-cover select-none"
      />
      <div class="pointer-events-none fixed inset-0 bg-white/25 dark:bg-slate-950/55 backdrop-blur-[2px]"></div>
    </template>

    <!-- Ambient soft glow orbs (shown when using default background) -->
    <template v-else>
      <div class="pointer-events-none absolute -top-40 -left-40 w-[420px] h-[420px] rounded-full bg-violet-200/30 dark:bg-violet-700/10 blur-3xl"></div>
      <div class="pointer-events-none absolute -bottom-40 -right-40 w-[460px] h-[460px] rounded-full bg-sky-200/30 dark:bg-sky-700/10 blur-3xl"></div>
    </template>

    <!-- Top Navigation / Brand Bar -->
    <header class="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 pt-5 pb-2">
      <div
        class="flex items-center justify-between gap-4 transition-all"
        :class="schoolStore.loginBgData ? 'bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl px-4 py-2.5 shadow-sm border border-white/60 dark:border-slate-800/70' : ''"
      >
      <!-- Brand / School -->
      <div class="flex items-center gap-3.5 min-w-0">
        <img
          v-if="schoolStore.logoData"
          :src="schoolStore.logoData"
          alt="โลโก้โรงเรียน"
          class="w-11 h-11 rounded-2xl object-contain bg-white border border-slate-200/80 p-1 shadow-sm shrink-0"
        />
        <div v-else class="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-violet-600/20 shrink-0">
          <GraduationCap class="w-6 h-6" />
        </div>
        <div class="min-w-0">
          <h1 class="text-lg sm:text-xl font-extrabold tracking-tight text-slate-800 truncate">
            <span class="text-violet-600">{{ (schoolStore.schoolName !== 'ผู้ช่วยครูประถมฯ' ? schoolStore.schoolName : 'Vue-School').slice(0, 1) }}</span><span>{{ (schoolStore.schoolName !== 'ผู้ช่วยครูประถมฯ' ? schoolStore.schoolName : 'Vue-School').slice(1) }}</span>
          </h1>
          <p class="text-[11px] text-slate-500 truncate hidden sm:block">
            {{ schoolStore.schoolSubtitle !== 'ระบบบริหารห้องเรียน ปพ.5' ? schoolStore.schoolSubtitle : 'ระบบบริหารห้องเรียน ปพ.5' }}
          </p>
        </div>
      </div>

      <!-- Right Action: Mode Switch Link + Theme Toggle -->
      <div class="flex items-center gap-3 sm:gap-4 shrink-0">
        <div class="text-xs sm:text-sm text-slate-500">
          <template v-if="mode === 'login'">
            <span class="hidden sm:inline">ครูใหม่ยังไม่มีบัญชี? </span>
            <button
              type="button"
              @click="switchMode('register')"
              class="font-semibold text-violet-600 hover:text-violet-700 hover:underline transition-colors"
            >
              สมัครใช้งาน
            </button>
          </template>
          <template v-else>
            <span class="hidden sm:inline">มีบัญชีอยู่แล้ว? </span>
            <button
              type="button"
              @click="switchMode('login')"
              class="font-semibold text-violet-600 hover:text-violet-700 hover:underline transition-colors"
            >
              เข้าสู่ระบบ
            </button>
          </template>
        </div>

        <button
          type="button"
          @click="themeStore.toggleTheme()"
          class="p-2.5 rounded-xl border border-slate-200/90 bg-white/90 text-slate-500 hover:bg-slate-100 shadow-xs backdrop-blur transition-colors"
          :title="themeStore.isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'"
          aria-label="สลับโหมดสี"
        >
          <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
          <Moon v-else class="w-4 h-4" />
        </button>
      </div>
      </div>
    </header>

    <!-- Main 2-Column Content -->
    <main class="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 py-6 sm:py-10 flex-1 flex items-center">
      <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
        <!-- Left Column: Custom Image or Default Flat Vector Illustration -->
        <div class="hidden lg:flex lg:col-span-7 items-center justify-center">
          <img
            v-if="schoolStore.loginIllustrationData"
            :src="schoolStore.loginIllustrationData"
            alt="ภาพประกอบหน้าเข้าสู่ระบบ"
            class="w-full max-w-[640px] max-h-[540px] object-contain rounded-3xl shadow-xl shadow-slate-900/10 ring-1 ring-slate-200/60 dark:ring-slate-800 select-none"
          />
          <svg
            v-else
            viewBox="0 0 520 440"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            class="w-full max-w-[480px] h-auto select-none"
            aria-hidden="true"
          >
            <!-- Soft Pastel Blue Organic Blob Backdrop -->
            <path
              d="M72 340C35 280 58 195 112 135C166 75 235 32 308 55C381 78 446 156 462 235C478 314 445 375 370 390C295 405 109 400 72 340Z"
              fill="#DCEEFF"
              class="dark:opacity-20"
            />
            <!-- Left Decorative Leaves -->
            <path d="M98 372C72 332 62 288 74 244C102 278 118 322 108 372H98Z" fill="#0F4C81" />
            <path d="M84 374C46 355 24 326 22 292C56 308 82 338 92 374H84Z" fill="#1E88E5" />
            <path d="M112 372C126 338 128 302 114 270C96 300 94 336 104 372H112Z" fill="#FBBF24" />
            <!-- Right Decorative Leaves -->
            <path d="M402 380C384 340 384 294 404 252C426 290 432 336 414 380H402Z" fill="#FBBF24" />
            <path d="M424 380C424 336 442 292 474 260C476 304 460 348 434 380H424Z" fill="#0F4C81" />
            <path d="M432 380C458 358 478 332 486 300C456 314 436 344 426 380H432Z" fill="#1E88E5" />
            <!-- Yellow Chair -->
            <rect x="268" y="196" width="52" height="98" rx="14" transform="rotate(6 268 196)" fill="#FCD34D" />
            <rect x="218" y="286" width="84" height="16" rx="8" fill="#F59E0B" />
            <path d="M240 302L228 386" stroke="#1E293B" stroke-width="6" stroke-linecap="round" />
            <path d="M286 302L298 386" stroke="#1E293B" stroke-width="6" stroke-linecap="round" />
            <!-- Teacher -->
            <path d="M214 282L186 286L176 378" stroke="#0F4C81" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M248 282L220 294L214 382" stroke="#1565C0" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" />
            <ellipse cx="172" cy="384" rx="12" ry="6" fill="#1E293B" />
            <ellipse cx="210" cy="388" rx="12" ry="6" fill="#1E293B" />
            <path d="M236 188C236 172 252 162 270 164C286 166 296 182 292 204L280 282H228L236 188Z" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="2" />
            <circle cx="258" cy="138" r="21" fill="#C68B59" />
            <path d="M238 134C238 118 254 110 270 116C280 120 282 132 276 138C268 128 248 128 238 134Z" fill="#1E40AF" />
            <circle cx="250" cy="139" r="5.5" stroke="#1E293B" stroke-width="1.8" fill="none" />
            <circle cx="263" cy="139" r="5.5" stroke="#1E293B" stroke-width="1.8" fill="none" />
            <line x1="255.5" y1="139" x2="257.5" y2="139" stroke="#1E293B" stroke-width="1.8" />
            <path d="M268 192L242 238L202 244" stroke="#F8FAFC" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="198" cy="244" r="6" fill="#C68B59" />
            <!-- Desk -->
            <rect x="116" y="256" width="246" height="12" rx="4" fill="#1E293B" />
            <path d="M142 268L124 398" stroke="#1E293B" stroke-width="10" stroke-linecap="round" />
            <path d="M336 268L354 398" stroke="#1E293B" stroke-width="10" stroke-linecap="round" />
            <path d="M168 268L178 398" stroke="#334155" stroke-width="7" stroke-linecap="round" />
            <path d="M312 268L302 398" stroke="#334155" stroke-width="7" stroke-linecap="round" />
            <!-- Laptop -->
            <path d="M150 206L164 256H214L202 206H150Z" fill="#CBD5E1" />
            <rect x="196" y="250" width="46" height="6" rx="2" fill="#94A3B8" />
            <!-- Plant -->
            <path d="M306 232H334L329 256H311L306 232Z" fill="#3B82F6" />
            <path d="M320 232C312 220 310 208 318 200C324 210 326 222 320 232Z" fill="#1E88E5" />
            <path d="M322 232C328 220 338 214 344 218C338 228 330 232 322 232Z" fill="#60A5FA" />
          </svg>
        </div>

        <!-- Right Column: Designer Card Form -->
        <div class="lg:col-span-5 w-full max-w-md mx-auto">
          <div class="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-[0_24px_60px_-15px_rgba(79,70,229,0.14)] p-7 sm:p-9">
            <!-- Heading -->
            <div class="mb-6">
              <h2 class="text-2xl sm:text-[28px] font-extrabold text-slate-800 tracking-tight leading-tight">
                {{ mode === 'login' ? 'ยินดีต้อนรับกลับมา!' : 'สมัครบัญชีคุณครู' }}
              </h2>
              <p class="text-xs sm:text-sm text-slate-400 mt-1.5">
                {{ mode === 'login' ? 'เข้าสู่ระบบเพื่อจัดการห้องเรียน เช็คชื่อ และบันทึกคะแนน' : 'กรอกข้อมูลเพื่อส่งคำขอเปิดใช้งานกับผู้ดูแลระบบ' }}
              </p>
            </div>

            <!-- Idle Auto-Logout Alert -->
            <div
              v-if="idleNotice"
              class="mb-5 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-sm flex items-start gap-3"
            >
              <Clock class="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <p class="text-xs leading-relaxed">{{ idleNotice }}</p>
            </div>

            <!-- Pending Admin Approval Alert -->
            <div
              v-if="pendingNotice"
              class="mb-5 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3"
            >
              <Clock class="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p class="font-bold text-amber-900">รอผู้ดูแลระบบ (Admin) อนุมัติ</p>
                <p class="text-xs text-amber-800 mt-0.5 leading-relaxed">{{ pendingNotice }}</p>
              </div>
            </div>

            <!-- Error Alert -->
            <div
              v-if="errorMsg"
              class="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2.5"
            >
              <AlertCircle class="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span class="text-xs sm:text-sm leading-relaxed">{{ errorMsg }}</span>
            </div>

            <!-- LOGIN FORM -->
            <form v-if="mode === 'login'" @submit.prevent="handleLogin" class="space-y-4">
              <div>
                <label class="block text-xs font-semibold text-slate-600 mb-1.5">ชื่อผู้ใช้งาน</label>
                <div class="group relative">
                  <User class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="username"
                    type="text"
                    required
                    autocomplete="username"
                    placeholder="กรอกชื่อผู้ใช้งาน (Username)"
                    class="login-input w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="block text-xs font-semibold text-slate-600">รหัสผ่าน</label>
                  <button
                    type="button"
                    @click="showForgotHint = !showForgotHint"
                    class="text-[11px] font-semibold text-slate-400 hover:text-violet-600 transition-colors"
                  >
                    ลืมรหัสผ่าน?
                  </button>
                </div>
                <div class="group relative">
                  <Lock class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="password"
                    :type="showPassword ? 'text' : 'password'"
                    required
                    autocomplete="current-password"
                    placeholder="กรอกรหัสผ่าน"
                    class="login-input w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                  <button
                    type="button"
                    @click="showPassword = !showPassword"
                    class="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-violet-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    :title="showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'"
                    aria-label="สลับการแสดงรหัสผ่าน"
                  >
                    <EyeOff v-if="showPassword" class="w-4 h-4" />
                    <Eye v-else class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p
                v-if="showForgotHint"
                class="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed"
              >
                หากลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบ (Admin) ของโรงเรียนเพื่อรีเซ็ตรหัสผ่านให้ครับ
              </p>

              <div class="pt-2">
                <button
                  type="submit"
                  :disabled="loading"
                  class="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-violet-600/25 transition-all flex items-center justify-center gap-2"
                >
                  <Loader2 v-if="loading" class="w-4 h-4 animate-spin" />
                  <span>{{ loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ' }}</span>
                  <ArrowRight v-if="!loading" class="w-4 h-4" />
                </button>
              </div>

              <div class="pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
                <span>ยังไม่มีบัญชีคุณครู? </span>
                <button
                  type="button"
                  @click="switchMode('register')"
                  class="font-semibold text-violet-600 hover:text-violet-700 hover:underline transition-colors"
                >
                  ส่งคำขอสมัครบัญชีใหม่
                </button>
              </div>
            </form>

            <!-- REGISTER FORM -->
            <form v-else @submit.prevent="handleRegister" class="space-y-3.5">
              <div class="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 text-xs text-violet-900 dark:text-violet-200 leading-relaxed">
                หลังส่งคำขอสมัครแล้ว <strong>ต้องรอผู้ดูแลระบบ (Admin) กดอนุมัติก่อน</strong> จึงจะเข้าใช้งานได้ครับ
              </div>

              <div class="group relative">
                <BadgeCheck class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                <input
                  v-model="regForm.full_name"
                  type="text"
                  required
                  placeholder="ชื่อ - นามสกุลคุณครู (เช่น ครูสมศรี มีเมตตา)"
                  class="login-input w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="group relative">
                  <Briefcase class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="regForm.position_title"
                    type="text"
                    placeholder="ตำแหน่ง / ชั้นที่ดูแล"
                    class="login-input w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                </div>

                <div class="group relative">
                  <User class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="regForm.username"
                    type="text"
                    required
                    placeholder="Username (เช่น kru_somsri)"
                    class="login-input w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="group relative">
                  <Lock class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="regForm.password"
                    :type="showRegPassword ? 'text' : 'password'"
                    required
                    minlength="8"
                    placeholder="รหัสผ่าน (อย่างน้อย 8 ตัว)"
                    class="login-input w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                  <button
                    type="button"
                    @click="showRegPassword = !showRegPassword"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-violet-600 transition-colors"
                    aria-label="สลับการแสดงรหัสผ่าน"
                  >
                    <EyeOff v-if="showRegPassword" class="w-4 h-4" />
                    <Eye v-else class="w-4 h-4" />
                  </button>
                </div>

                <div class="group relative">
                  <Lock class="w-4 h-4 text-slate-400 group-focus-within:text-violet-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                  <input
                    v-model="regForm.confirm_password"
                    :type="showRegPassword ? 'text' : 'password'"
                    required
                    minlength="8"
                    placeholder="ยืนยันรหัสผ่าน"
                    class="login-input w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:border-violet-600 focus:ring-4 focus:ring-violet-500/15 transition-all"
                  />
                </div>
              </div>

              <!-- Live Password Strength Checklist -->
              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                <div
                  v-for="rule in passwordRules"
                  :key="rule.key"
                  class="flex items-center gap-1.5 text-xs transition-colors"
                  :class="rule.met ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'"
                >
                  <CheckCircle2 v-if="rule.met" class="w-3.5 h-3.5 shrink-0" />
                  <Circle v-else class="w-3.5 h-3.5 shrink-0" />
                  <span>{{ rule.label }}</span>
                </div>
              </div>

              <div class="pt-1">
                <button
                  type="submit"
                  :disabled="loading"
                  class="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-violet-600/25 transition-all flex items-center justify-center gap-2"
                >
                  <Loader2 v-if="loading" class="w-4 h-4 animate-spin" />
                  <span>{{ loading ? 'กำลังส่งคำขอ...' : 'ส่งคำขอสมัครบัญชีคุณครู' }}</span>
                  <ArrowRight v-if="!loading" class="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>

    <footer class="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-10 pb-5 text-center sm:text-left text-[11px] text-slate-400">
      ระบบบริหารห้องเรียนและงานวัดผลประเมินผล (ปพ.5 / ปพ.6)
    </footer>
  </div>
</template>

<style scoped>
.login-input:-webkit-autofill,
.login-input:-webkit-autofill:hover,
.login-input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #ffffff inset;
  -webkit-text-fill-color: #1e293b;
  transition: background-color 5000s ease-in-out 0s;
}

:global(html.dark) .login-input:-webkit-autofill,
:global(html.dark) .login-input:-webkit-autofill:hover,
:global(html.dark) .login-input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #0f172a inset;
  -webkit-text-fill-color: #f1f5f9;
}
</style>
