import { defineStore } from 'pinia'
import api from '../api/axios'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    token: null
  }),

  getters: {
    isAuthenticated: (state) => !!state.token,
    isAdmin: (state) => state.user?.isAdmin || false,
    isSuperuser: (state) => state.user?.isSuperuser || false
  },

  actions: {
    async login(phone, email, code) {
      try {
        const response = await api.post('/auth/otp/verify', {
          phone,
          email,
          code
        })

        if (response.data.success) {
          this.token = response.data.token
          this.user = response.data.user
          localStorage.setItem('token', this.token)
          return { success: true }
        }
        return response.data
      } catch (error) {
        return {
          success: false,
          error: error.response?.data?.error || 'Inloggning misslyckades'
        }
      }
    },

    async requestOTP(phone, email) {
      try {
        const response = await api.post('/auth/otp/request', {
          phone,
          email
        })
        return response.data
      } catch (error) {
        return {
          success: false,
          error: error.response?.data?.error || 'Kunde inte skicka OTP-kod'
        }
      }
    },

    async fetchUser() {
      try {
        const token = localStorage.getItem('token')
        if (!token) return

        const response = await api.get('/auth/me')

        if (response.data.success) {
          this.token = token
          this.user = response.data.user
        }
      } catch (error) {
        this.logout()
      }
    },

    logout() {
      this.user = null
      this.token = null
      localStorage.removeItem('token')
      api.post('/auth/logout').catch(() => {})
    },

    setAuth(token, user) {
      this.token = token
      this.user = user
      localStorage.setItem('token', token)
    }
  }
})
