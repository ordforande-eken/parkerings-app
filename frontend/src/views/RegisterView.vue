<template>
  <div class="register-view">
    <div class="container">
      <div class="card register-card">
        <h1>Registrera dig</h1>
        <p class="subtitle">Fyll i dina uppgifter för att registrera dig som hyrestagare</p>

        <!-- Steg 1: Fyll i uppgifter -->
        <form @submit.prevent="handleRequestOTP" v-if="step === 1">
          <div class="form-group">
            <label>Namn *</label>
            <input
              v-model="formData.display_name"
              type="text"
              placeholder="Förnamn Efternamn"
              :disabled="loading"
              required
            />
          </div>

          <div class="form-group">
            <label>Telefonnummer *</label>
            <input
              v-model="formData.phone"
              type="tel"
              placeholder="0701234567"
              :disabled="loading"
              required
            />
          </div>

          <div class="form-group">
            <label>E-post (valfritt)</label>
            <input
              v-model="formData.email"
              type="email"
              placeholder="namn@example.com"
              :disabled="loading"
            />
          </div>

          <button type="submit" class="btn-primary" :disabled="loading || !isFormValid">
            {{ loading ? 'Skickar...' : 'Skicka verifieringskod' }}
          </button>

          <button type="button" class="btn-secondary" @click="router.push('/')">
            Tillbaka till inloggning
          </button>

          <div v-if="error" class="error-message">
            {{ error }}
          </div>
        </form>

        <!-- Steg 2: Verifiera med OTP -->
        <form @submit.prevent="handleVerify" v-else-if="step === 2">
          <p class="info-text">
            En verifieringskod har skickats till {{ formData.phone }}.
            Ange koden nedan för att slutföra registreringen.
          </p>

          <div class="form-group">
            <label>Verifieringskod</label>
            <input
              v-model="code"
              type="text"
              placeholder="123456"
              maxlength="6"
              :disabled="loading"
              autofocus
            />
          </div>

          <button type="submit" class="btn-primary" :disabled="loading || !code">
            {{ loading ? 'Verifierar...' : 'Slutför registrering' }}
          </button>

          <button type="button" class="btn-secondary" @click="step = 1" :disabled="loading">
            Tillbaka
          </button>

          <div v-if="error" class="error-message">
            {{ error }}
          </div>
        </form>

        <!-- Steg 3: Klart / Väntar på godkännande -->
        <div v-else class="success-container">
          <template v-if="isPending">
            <div class="pending-icon">⏳</div>
            <h2>Väntar på godkännande</h2>
            <p>Din registrering har mottagits och väntar på godkännande av administratör.</p>
            <p class="pending-info">Du kommer att kunna logga in när din registrering har godkänts.</p>
            <button class="btn-secondary" @click="router.push('/')">
              Tillbaka till startsidan
            </button>
          </template>
          <template v-else>
            <div class="success-icon">✓</div>
            <h2>Registrering klar!</h2>
            <p>Du är nu registrerad och inloggad.</p>
            <button class="btn-primary" @click="router.push('/dashboard')">
              Gå till dashboard
            </button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import api from '../api/axios'

const router = useRouter()
const authStore = useAuthStore()

const step = ref(1)
const loading = ref(false)
const error = ref('')
const code = ref('')

const formData = ref({
  display_name: '',
  phone: '',
  email: ''
})

const isFormValid = computed(() => {
  return formData.value.display_name && formData.value.phone
})

// Normalisera telefonnummer
const normalizePhone = (phone) => {
  let cleaned = phone.replace(/\D/g, '')
  if (cleaned.startsWith('0')) {
    cleaned = '46' + cleaned.substring(1)
  }
  return cleaned
}

const handleRequestOTP = async () => {
  if (!isFormValid.value) {
    error.value = 'Fyll i namn och telefonnummer'
    return
  }

  loading.value = true
  error.value = ''

  try {
    const normalizedPhone = normalizePhone(formData.value.phone)

    // Skicka registreringsförfrågan med OTP
    const res = await api.post('/auth/register-request', {
      phone: normalizedPhone,
      email: formData.value.email || null,
      display_name: formData.value.display_name
    })

    if (res.data.success) {
      step.value = 2
    } else {
      error.value = res.data.error || 'Kunde inte skicka verifieringskod'
    }
  } catch (err) {
    error.value = err.response?.data?.error || 'Kunde inte skicka verifieringskod'
  }

  loading.value = false
}

const isPending = ref(false)

const handleVerify = async () => {
  if (!code.value) {
    error.value = 'Ange verifieringskod'
    return
  }

  loading.value = true
  error.value = ''

  try {
    const normalizedPhone = normalizePhone(formData.value.phone)

    // Verifiera och slutför registrering
    const res = await api.post('/auth/register-verify', {
      phone: normalizedPhone,
      code: code.value
    })

    if (res.data.success) {
      if (res.data.pending) {
        // Registrering väntar på godkännande
        isPending.value = true
        step.value = 3
      } else {
        // Direkt godkänd (borde inte hända med nya flödet)
        authStore.setAuth(res.data.token, res.data.user)
        step.value = 3
      }
    } else {
      error.value = res.data.error || 'Verifiering misslyckades'
    }
  } catch (err) {
    error.value = err.response?.data?.error || 'Verifiering misslyckades'
  }

  loading.value = false
}
</script>

<style scoped>
.register-view {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
}

.register-card {
  max-width: 500px;
  width: 100%;
}

.register-card h1 {
  text-align: center;
  margin-bottom: 10px;
  color: #333;
}

.subtitle {
  text-align: center;
  color: #666;
  margin-bottom: 30px;
}

.form-group {
  margin-bottom: 20px;
}

.form-group label {
  display: block;
  margin-bottom: 8px;
  font-weight: 500;
  color: #333;
}

.form-group input {
  width: 100%;
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
}

.form-group input:focus {
  outline: none;
  border-color: #667eea;
}

button {
  width: 100%;
  padding: 14px 20px;
  border: none;
  border-radius: 8px;
  font-size: 16px;
  cursor: pointer;
  margin-bottom: 10px;
}

.btn-primary {
  background-color: #667eea;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background-color: #5a6fd6;
}

.btn-primary:disabled {
  background-color: #ccc;
  cursor: not-allowed;
}

.btn-secondary {
  background-color: #6c757d;
  color: white;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #5a6268;
}

.error-message {
  background-color: #f8d7da;
  color: #721c24;
  padding: 12px;
  border-radius: 8px;
  margin-top: 20px;
}

.info-text {
  background-color: #d1ecf1;
  color: #0c5460;
  padding: 12px;
  border-radius: 8px;
  margin-bottom: 20px;
  text-align: center;
}

.success-container {
  text-align: center;
  padding: 20px 0;
}

.success-icon {
  width: 80px;
  height: 80px;
  background-color: #4CAF50;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  margin: 0 auto 20px;
}

.success-container h2 {
  color: #333;
  margin-bottom: 10px;
}

.success-container p {
  color: #666;
  margin-bottom: 20px;
}

.pending-icon {
  width: 80px;
  height: 80px;
  background-color: #ff9800;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  margin: 0 auto 20px;
}

.pending-info {
  font-size: 14px;
  color: #888;
}
</style>
