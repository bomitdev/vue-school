<script setup>
import { computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'
import { useClassroomStore } from './stores/classroom'
import { useThemeStore } from './stores/theme'
import { useSchoolStore } from './stores/school'
import {
  LayoutDashboard,
  CalendarCheck,
  BookOpenCheck,
  FileText,
  Award,
  Users,
  UserCog,
  Settings,
  LogOut,
  GraduationCap,
  Sun,
  Moon,
  CalendarDays
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const classroomStore = useClassroomStore()
const themeStore = useThemeStore()
const schoolStore = useSchoolStore()

const allNavItems = [
  { to: '/', label: 'ภาพรวมวันนี้', icon: LayoutDashboard },
  { to: '/attendance', label: 'เช็คชื่อมาเรียน', icon: CalendarCheck },
  { to: '/schedules', label: 'ตารางเรียน', icon: CalendarDays },
  { to: '/grades', label: 'คะแนน & ตัดเกรด', icon: BookOpenCheck },
  { to: '/report-cards', label: 'ออกใบ ปพ.6', icon: FileText },
  { to: '/evaluations', label: 'คุณลักษณะ & พัฒนาการ', icon: Award },
  { to: '/students', label: 'ห้องเรียน & นักเรียน', icon: Users },
  { to: '/teachers', label: 'คณะครู & แชร์ระบบ', icon: UserCog, adminOnly: true },
  { to: '/settings', label: 'ตั้งค่าพื้นฐาน', icon: Settings, adminOnly: true }
]

const navItems = computed(() =>
  allNavItems.filter((item) => !item.adminOnly || auth.isAdmin)
)

const IDLE_TIMEOUT_MS = 15 * 60 * 1000 // ออกจากระบบอัตโนมัติเมื่อไม่ใช้งาน 15 นาที
const LAST_ACTIVE_KEY = 'vue_school_last_active'
let idleCheckTimer = null
let lastWriteTs = 0

function recordActivity() {
  if (!auth.isLoggedIn) return
  const now = Date.now()
  if (now - lastWriteTs > 5000) {
    lastWriteTs = now
    localStorage.setItem(LAST_ACTIVE_KEY, String(now))
  }
}

function checkIdleTimeout() {
  if (!auth.isLoggedIn) return
  const last = Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0)
  if (!last) {
    localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()))
    return
  }
  if (Date.now() - last >= IDLE_TIMEOUT_MS) {
    auth.logout()
    router.push({ path: '/login', query: { reason: 'idle' } })
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    checkIdleTimeout()
  }
}

const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click']

onMounted(() => {
  themeStore.initTheme()
  schoolStore.fetchSchool()
  if (auth.isLoggedIn) {
    checkIdleTimeout()
    if (auth.isLoggedIn) {
      recordActivity()
      auth.fetchMe()
      classroomStore.fetchClassrooms()
    }
  }
  activityEvents.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }))
  document.addEventListener('visibilitychange', handleVisibilityChange)
  idleCheckTimer = setInterval(checkIdleTimeout, 30000)
})

onBeforeUnmount(() => {
  activityEvents.forEach((evt) => window.removeEventListener(evt, recordActivity))
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (idleCheckTimer) clearInterval(idleCheckTimer)
})

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) {
      classroomStore.fetchClassrooms()
    }
  }
)

function handleLogout() {
  auth.logout()
  router.push('/login')
}
</script>

<template>
  <div v-if="route.meta.guest" class="min-h-screen bg-slate-50">
    <router-view />
  </div>

  <div v-else class="min-h-screen bg-slate-50 theme-page-bg flex flex-col md:flex-row transition-colors duration-300">
    <!-- Sidebar (Desktop) -->
    <aside class="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white theme-surface-glass border-r border-slate-200 z-20">
      <div class="p-5 border-b border-slate-100 flex items-center gap-3">
        <img
          v-if="schoolStore.logoData"
          :src="schoolStore.logoData"
          alt="โลโก้โรงเรียน"
          class="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shrink-0 shadow-xs"
        />
        <div v-else class="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
          <GraduationCap class="w-6 h-6" />
        </div>
        <div class="min-w-0">
          <h1 class="font-bold text-slate-800 leading-tight truncate" :title="schoolStore.schoolName">
            {{ schoolStore.schoolName }}
          </h1>
          <p class="text-xs text-slate-500 truncate" :title="schoolStore.schoolSubtitle">
            {{ schoolStore.schoolSubtitle }}
          </p>
        </div>
      </div>

      <nav class="flex-1 p-3 space-y-1">
        <router-link
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors"
          :class="route.path === item.to
            ? 'bg-indigo-50 text-indigo-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'"
        >
          <div class="flex items-center gap-3">
            <component :is="item.icon" class="w-5 h-5 shrink-0" />
            <span>{{ item.label }}</span>
          </div>
          <span
            v-if="item.to === '/teachers' && auth.isAdmin && auth.pendingTeacherCount > 0"
            class="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-500 text-white"
          >
            {{ auth.pendingTeacherCount }}
          </span>
        </router-link>
      </nav>

      <div class="p-4 border-t border-slate-100">
        <div class="bg-slate-50 rounded-xl p-3 mb-2">
          <p class="text-sm font-semibold text-slate-800 truncate">{{ auth.teacher?.full_name }}</p>
          <p class="text-xs text-slate-500 truncate">{{ auth.teacher?.position_title || 'ครูผู้สอน' }}</p>
        </div>
        <button
          @click="handleLogout"
          class="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 rounded-xl transition-colors font-medium"
        >
          <LogOut class="w-4 h-4" />
          <span>ออกจากระบบ</span>
        </button>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="print-main flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-6">
      <!-- Top Header -->
      <header class="no-print sticky top-0 z-10 bg-white/90 theme-surface-glass backdrop-blur border-b border-slate-200 px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 md:hidden min-w-0">
          <img
            v-if="schoolStore.logoData"
            :src="schoolStore.logoData"
            alt="โลโก้โรงเรียน"
            class="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
          />
          <div v-else class="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap class="w-5 h-5" />
          </div>
          <span class="font-bold text-slate-800 text-sm truncate max-w-[160px]">{{ schoolStore.schoolName }}</span>
        </div>

        <div class="hidden md:block">
          <p class="text-sm text-slate-500">
            สวัสดีครับ/ค่ะ <span class="font-semibold text-slate-800">{{ auth.teacher?.full_name }}</span>
          </p>
        </div>

        <!-- Global Classroom Selector -->
        <div class="flex items-center gap-2 ml-auto">
          <label class="text-xs md:text-sm text-slate-500 font-medium">ห้องเรียนที่กำลังดูแล:</label>
          <select
            :value="classroomStore.selectedClassroomId"
            @change="classroomStore.selectClassroom($event.target.value)"
            class="bg-indigo-50 border border-indigo-200 text-indigo-800 text-sm font-semibold rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option v-if="classroomStore.classrooms.length === 0" :value="0">ยังไม่มีห้องเรียน</option>
            <option
              v-for="room in classroomStore.classrooms"
              :key="room.id"
              :value="room.id"
            >
              ชั้น {{ room.grade_level }}/{{ room.room_number }} (ปี {{ room.academic_year }})
            </option>
          </select>

          <button
            type="button"
            @click="themeStore.toggleTheme()"
            class="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 transition-colors"
            :title="themeStore.isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'"
            aria-label="สลับโหมดสี"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4" />
          </button>

          <button
            @click="handleLogout"
            class="md:hidden p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
            title="ออกจากระบบ"
          >
            <LogOut class="w-5 h-5" />
          </button>
        </div>
      </header>

      <!-- Page View -->
      <main class="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
        <router-view />
      </main>
    </div>

    <!-- Bottom Tab Navigation (Mobile & Tablet Friendly for Teachers in Classroom) -->
    <nav class="no-print md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-1.5 px-1 z-30 shadow-lg">
      <router-link
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] font-medium"
        :class="route.path === item.to ? 'text-indigo-600' : 'text-slate-500'"
      >
        <component :is="item.icon" class="w-5 h-5 mb-0.5" />
        <span class="truncate max-w-[68px]">{{ item.label.split(' ')[0] }}</span>
      </router-link>
    </nav>
  </div>
</template>
