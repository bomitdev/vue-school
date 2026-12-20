import { defineStore } from 'pinia'
import { ref } from 'vue'

const STORAGE_KEY = 'vue-school-theme'
const COLOR_STORAGE_KEY = 'vue-school-color-theme'

export const THEME_PRESETS = [
  { id: 'indigo', name: 'น้ำเงินคราม', swatch: '#4f46e5' },
  { id: 'violet', name: 'ม่วงโมเดิร์น', swatch: '#7c3aed' },
  { id: 'sky', name: 'ฟ้าสดใส', swatch: '#0284c7' },
  { id: 'emerald', name: 'เขียวมรกต', swatch: '#059669' },
  { id: 'rose', name: 'ชมพูกุหลาบ', swatch: '#e11d48' },
  { id: 'amber', name: 'ส้มทองอบอุ่น', swatch: '#d97706' }
]

export const useThemeStore = defineStore('theme', () => {
  const isDark = ref(false)
  const colorTheme = ref('indigo')

  function applyTheme(dark) {
    isDark.value = dark
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark)
    }
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
    } catch {}
  }

  function applyColorTheme(id) {
    const valid = THEME_PRESETS.some((t) => t.id === id) ? id : 'indigo'
    colorTheme.value = valid
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', valid)
    }
    try {
      localStorage.setItem(COLOR_STORAGE_KEY, valid)
    } catch {}
  }

  function initTheme() {
    let savedColor = null
    try {
      savedColor = localStorage.getItem(COLOR_STORAGE_KEY)
    } catch {}
    applyColorTheme(savedColor || 'indigo')

    let saved = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {}
    if (saved === 'dark' || saved === 'light') {
      applyTheme(saved === 'dark')
      return
    }
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    applyTheme(Boolean(prefersDark))
  }

  function toggleTheme() {
    applyTheme(!isDark.value)
  }

  return {
    isDark,
    colorTheme,
    presets: THEME_PRESETS,
    initTheme,
    toggleTheme,
    applyTheme,
    applyColorTheme
  }
})
