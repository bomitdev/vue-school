import { defineStore } from 'pinia'
import http from '../api/http'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('vue_school_token') || '',
    teacher: JSON.parse(localStorage.getItem('vue_school_teacher') || 'null'),
    pendingTeacherCount: 0
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token),
    isAdmin: (state) => state.teacher?.role === 'admin'
  },
  actions: {
    async login(username, password) {
      const { data } = await http.post('/auth/login', { username, password })
      this.token = data.token
      this.teacher = data.teacher
      localStorage.setItem('vue_school_token', data.token)
      localStorage.setItem('vue_school_teacher', JSON.stringify(data.teacher))
      localStorage.setItem('vue_school_last_active', String(Date.now()))
      if (data.teacher?.role === 'admin') {
        this.refreshPendingCount()
      }
    },
    async register(payload) {
      const { data } = await http.post('/auth/register', payload)
      if (!data.pending_approval && data.token) {
        this.token = data.token
        this.teacher = data.teacher
        localStorage.setItem('vue_school_token', data.token)
        localStorage.setItem('vue_school_teacher', JSON.stringify(data.teacher))
        localStorage.setItem('vue_school_last_active', String(Date.now()))
      }
      return data
    },
    async fetchMe() {
      if (!this.token) return
      try {
        const { data } = await http.get('/auth/me')
        this.teacher = data.teacher
        localStorage.setItem('vue_school_teacher', JSON.stringify(data.teacher))
        if (data.teacher?.role === 'admin') {
          this.refreshPendingCount()
        }
      } catch {
        // handled by 401 interceptor if token invalid
      }
    },
    async refreshPendingCount() {
      if (!this.token || this.teacher?.role !== 'admin') {
        this.pendingTeacherCount = 0
        return
      }
      try {
        const { data } = await http.get('/teachers')
        this.pendingTeacherCount = data.filter((t) => t.approval_status === 'pending').length
      } catch {
        // ignore
      }
    },
    async updateProfile(payload) {
      const { data } = await http.put('/auth/profile', payload)
      this.teacher = data.teacher
      localStorage.setItem('vue_school_teacher', JSON.stringify(data.teacher))
      return data
    },
    logout() {
      this.token = ''
      this.teacher = null
      this.pendingTeacherCount = 0
      localStorage.removeItem('vue_school_token')
      localStorage.removeItem('vue_school_teacher')
      localStorage.removeItem('vue_school_last_active')
    }
  }
})
