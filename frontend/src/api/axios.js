import axios from 'axios'

// Använd relativ URL för att proxy ska fungera via Vite
const api = axios.create({
  baseURL: '/api',
  withCredentials: true
})

// Lägg till token i alla requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export default api
