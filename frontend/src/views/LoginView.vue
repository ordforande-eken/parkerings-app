<template>
  <div class="login-view">
    <div class="container">
      <div class="card login-card">
        <h1>Logga in</h1>
        <p class="subtitle">Ange telefonnummer för att få en inloggningskod</p>

        <form @submit.prevent="handleRequestOTP" v-if="!otpSent">
          <div class="form-group">
            <label>Telefonnummer</label>
            <input
              v-model="identifier"
              type="tel"
              placeholder="0701234567"
              :disabled="loading"
              autofocus
            />
          </div>

          <button type="submit" class="btn-primary" :disabled="loading || !identifier">
            {{ loading ? 'Skickar...' : 'Skicka inloggningskod' }}
          </button>

          <button type="button" class="btn-secondary" @click="router.push('/')">
            Tillbaka till startsidan
          </button>

          <div v-if="error" class="error-message">
            {{ error }}
          </div>
        </form>

        <form @submit.prevent="handleLogin" v-else>
          <p class="info-text">
            En inloggningskod har skickats till {{ identifier }}.
            Ange koden nedan.
          </p>

          <div class="form-group">
            <label>Inloggningskod</label>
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
            {{ loading ? 'Verifierar...' : 'Logga in' }}
          </button>

          <button type="button" class="btn-secondary" @click="reset" :disabled="loading">
            Tillbaka till inloggning
          </button>

          <div v-if="error" class="error-message">
            {{ error }}
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const identifier = ref('')
const code = ref('')
const otpSent = ref(false)
const loading = ref(false)
const error = ref('')

// Avgör om input är e-post eller telefon
const isEmail = computed(() => identifier.value.includes('@'))
const phone = computed(() => isEmail.value ? null : identifier.value)
const email = computed(() => isEmail.value ? identifier.value : null)

const handleRequestOTP = async () => {
  if (!identifier.value) {
    error.value = 'Ange telefonnummer eller e-post'
    return
  }

  loading.value = true
  error.value = ''

  const result = await authStore.requestOTP(phone.value, email.value)

  if (result.success) {
    otpSent.value = true
  } else {
    error.value = result.error || 'Kunde inte skicka inloggningskod'
  }

  loading.value = false
}

const handleLogin = async () => {
  if (!code.value) {
    error.value = 'Ange inloggningskod'
    return
  }

  loading.value = true
  error.value = ''

  const result = await authStore.login(phone.value, email.value, code.value)

  if (result.success) {
    router.push('/dashboard')
  } else {
    error.value = result.error || 'Inloggning misslyckades'
  }

  loading.value = false
}

const reset = () => {
  otpSent.value = false
  code.value = ''
  error.value = ''
}
</script>

<style scoped>
.login-view {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
}

.login-card {
  max-width: 500px;
  width: 100%;
}

.login-card h1 {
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

button {
  width: 100%;
  margin-bottom: 10px;
}

.btn-secondary {
  background-color: #6c757d;
}

.btn-secondary:hover {
  background-color: #5a6268;
}

.btn-register {
  width: 100%;
  padding: 10px 20px;
  background-color: transparent;
  color: #667eea;
  border: 1px solid #667eea;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  margin-top: 10px;
}

.btn-register:hover {
  background-color: #667eea;
  color: white;
}

.btn-link {
  background: none;
  border: none;
  color: #666;
  font-size: 14px;
  cursor: pointer;
  text-decoration: underline;
  padding: 10px;
}

.btn-link:hover {
  color: #333;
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
</style>
