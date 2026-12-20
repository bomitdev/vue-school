import { defineStore } from 'pinia'
import { ref } from 'vue'
import http from '../api/http'

export const useSchoolStore = defineStore('school', () => {
  const schoolName = ref('ผู้ช่วยครูประถมฯ')
  const schoolSubtitle = ref('ระบบบริหารห้องเรียน ปพ.5')
  const directorName = ref('')
  const logoData = ref(null)
  const loginIllustrationData = ref(null)
  const loginBgData = ref(null)
  const loaded = ref(false)

  async function fetchSchool() {
    try {
      const { data } = await http.get('/school')
      schoolName.value = data.school_name || 'ผู้ช่วยครูประถมฯ'
      schoolSubtitle.value = data.school_subtitle || 'ระบบบริหารห้องเรียน ปพ.5'
      directorName.value = data.director_name || ''
      logoData.value = data.logo_data || null
      loginIllustrationData.value = data.login_illustration_data || null
      loginBgData.value = data.login_bg_data || null
      loaded.value = true
    } catch {
      // Keep defaults if offline/unavailable
    }
  }

  async function updateSchool(payload) {
    const { data } = await http.put('/school', payload)
    schoolName.value = data.school_name
    schoolSubtitle.value = data.school_subtitle
    directorName.value = data.director_name || ''
    logoData.value = data.logo_data || null
    loginIllustrationData.value = data.login_illustration_data || null
    loginBgData.value = data.login_bg_data || null
    return data
  }

  return {
    schoolName,
    schoolSubtitle,
    directorName,
    logoData,
    loginIllustrationData,
    loginBgData,
    loaded,
    fetchSchool,
    updateSchool
  }
})
