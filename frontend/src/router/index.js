import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

import LoginView from '../views/LoginView.vue'
import DashboardView from '../views/DashboardView.vue'
import StudentsView from '../views/StudentsView.vue'
import AttendanceView from '../views/AttendanceView.vue'
import GradesView from '../views/GradesView.vue'
import EvaluationView from '../views/EvaluationView.vue'
import TeachersView from '../views/TeachersView.vue'
import ReportCardView from '../views/ReportCardView.vue'
import SettingsView from '../views/SettingsView.vue'
import ScheduleView from '../views/ScheduleView.vue'

const routes = [
  { path: '/login', name: 'login', component: LoginView, meta: { guest: true } },
  { path: '/', name: 'dashboard', component: DashboardView },
  { path: '/attendance', name: 'attendance', component: AttendanceView },
  { path: '/schedules', name: 'schedules', component: ScheduleView },
  { path: '/grades', name: 'grades', component: GradesView },
  { path: '/report-cards', name: 'report-cards', component: ReportCardView },
  { path: '/evaluations', name: 'evaluations', component: EvaluationView },
  { path: '/students', name: 'students', component: StudentsView },
  { path: '/teachers', name: 'teachers', component: TeachersView, meta: { requiresAdmin: true } },
  { path: '/settings', name: 'settings', component: SettingsView, meta: { requiresAdmin: true } }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (!to.meta.guest && !auth.isLoggedIn) {
    return '/login'
  }
  if (to.meta.guest && auth.isLoggedIn) {
    return '/'
  }
  if (to.meta.requiresAdmin && !auth.isAdmin) {
    return '/'
  }
})

export default router
