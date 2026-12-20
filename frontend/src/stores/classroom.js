import { defineStore } from 'pinia'
import http from '../api/http'

export const useClassroomStore = defineStore('classroom', {
  state: () => ({
    classrooms: [],
    gradeClassrooms: [],
    selectedClassroomId: Number(localStorage.getItem('selected_classroom_id') || 0),
    loading: false
  }),
  getters: {
    selectedClassroom(state) {
      return state.classrooms.find((c) => c.id === state.selectedClassroomId) || null
    }
  },
  actions: {
    async fetchClassrooms() {
      this.loading = true
      try {
        const { data } = await http.get('/classrooms')
        this.classrooms = data
        if (data.length > 0) {
          const exists = data.some((c) => c.id === this.selectedClassroomId)
          if (!exists) {
            this.selectClassroom(data[0].id)
          }
        } else {
          this.selectedClassroomId = 0
        }
      } finally {
        this.loading = false
      }
    },
    async fetchGradeClassrooms() {
      try {
        const { data } = await http.get('/classrooms', {
          params: { include_subject_rooms: 1 }
        })
        this.gradeClassrooms = data
      } catch {
        this.gradeClassrooms = this.classrooms
      }
    },
    selectClassroom(id) {
      this.selectedClassroomId = Number(id)
      localStorage.setItem('selected_classroom_id', String(id))
    }
  }
})
