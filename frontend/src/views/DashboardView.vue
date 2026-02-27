<template>
  <div class="dashboard-view">
    <div class="container">
      <header class="dashboard-header">
        <h1>Min parkering</h1>
        <div class="header-actions">
          <button v-if="authStore.isAdmin || authStore.isSuperuser" @click="goToAdmin" class="btn-secondary">
            Admin
          </button>
          <button @click="handleLogout" class="btn-secondary">Logga ut</button>
        </div>
      </header>

      <div v-if="loading" class="loading">Laddar...</div>

      <div v-else>
        <!-- Användarinfo -->
        <div class="card">
          <h2>Mina uppgifter</h2>
          <div class="user-info">
            <p><strong>Namn:</strong> {{ user?.display_name || '-' }}</p>
            <p><strong>Telefon:</strong> {{ formatPhone(user?.phone) }}</p>
          </div>
          <button @click="handleDeleteAccount" class="btn-danger btn-delete-account" :disabled="deleting">
            {{ deleting ? 'Tar bort...' : 'Ta bort mig' }}
          </button>
        </div>

        <!-- Min parkeringsplats -->
        <div class="card" v-if="myParkingSpot">
          <h2>Min parkeringsplats</h2>
          <div class="spot-row">
            <div class="spot-number-ring">
              <span class="spot-number">{{ myParkingSpot.spot_number }}</span>
            </div>
            <div class="spot-meta">
              <span class="spot-type-label">
                <svg v-if="myParkingSpot.type === 'Motorvärmare'" class="spot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 2v4M6.34 6.34l2.83 2.83M2 12h4M4.93 19.07l2.83-2.83M12 18v4M17.66 17.66l2.83 2.83M18 12h4M17.66 6.34l-2.83 2.83"/>
                  <circle cx="12" cy="12" r="4"/>
                </svg>
                <svg v-else class="spot-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 21V8l9-5 9 5v13"/>
                  <path d="M3 21h18"/>
                </svg>
                {{ myParkingSpot.type }}
              </span>
              <span class="spot-status">Aktiv</span>
            </div>
          </div>
          <button @click="handleReleaseSpot" class="btn-danger btn-release" :disabled="releasing">
            {{ releasing ? 'Frigör...' : 'Säg upp plats' }}
          </button>
        </div>

        <!-- Ingen parkering -->
        <div class="card" v-else>
          <h2>Parkering</h2>
          <p class="no-parking-message">Du har ingen parkeringsplats för tillfället.</p>
          
          <div class="parking-summary">
            <div class="summary-item">
              <strong>Motorvärmare:</strong> {{ availableByType('Motorvärmare') }} lediga
            </div>
            <div class="summary-item">
              <strong>Carport:</strong> {{ availableByType('Carport') }} lediga
            </div>
          </div>

          <div class="queue-actions">
            <button 
              @click="handleJoinQueue('Motorvärmare')" 
              class="btn-primary"
              :disabled="isInQueue('Motorvärmare')"
            >
              {{ isInQueue('Motorvärmare') ? 'I kön för motorvärmare' : 'Ställ dig i kö för motorvärmare' }}
            </button>
            <button 
              @click="handleJoinQueue('Carport')" 
              class="btn-primary"
              :disabled="isInQueue('Carport')"
            >
              {{ isInQueue('Carport') ? 'I kön för carport' : 'Ställ dig i kö för carport' }}
            </button>
          </div>
        </div>

        <!-- Min köposition -->
        <div class="card" v-if="queueEntries.length > 0">
          <h2>Min plats i kön</h2>
          <div v-for="entry in queueEntries" :key="entry.id" :class="['queue-entry', { 'offer-sent': entry.offer_sent_at }]">
            <div class="queue-info">
              <span class="queue-type">{{ entry.queue_type || entry.spot_type }}</span>
              <span class="queue-position">Plats {{ entry.position_in_queue }} i kön</span>
            </div>

            <!-- Om erbjudande skickats -->
            <template v-if="entry.offer_sent_at">
              <div class="offer-status">
                <span class="offer-badge">Erbjudande skickat</span>
                <p class="offer-date">{{ new Date(entry.offer_sent_at).toLocaleDateString('sv-SE') }}</p>
                <p class="offer-instruction">Svara JA eller NEJ via SMS till det meddelande du fått.</p>
              </div>
            </template>

            <!-- Om inget erbjudande skickats -->
            <template v-else>
              <p class="wait-estimate">
                Uppskattad väntetid: {{ formatWaitTime(entry.estimated_wait_months) }}
              </p>
              <button @click="handleLeaveQueue(entry.id)" class="btn-secondary btn-small">Lämna kön</button>
            </template>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import api from '../api/axios'

const router = useRouter()
const authStore = useAuthStore()

const loading = ref(true)
const user = ref(null)
const myParkingSpot = ref(null)
const allSpots = ref([])
const queueEntries = ref([])
const releasing = ref(false)
const deleting = ref(false)

// Computed helpers
const availableByType = (type) => allSpots.value.filter(s => s.type === type && s.status === 'available').length

onMounted(async () => {
  await fetchData()
})

const fetchData = async () => {
  loading.value = true
  try {
    // Hämta användare
    const userRes = await api.get('/auth/me')
    user.value = userRes.data.user

    // Hämta parkeringsplatser
    const spotsRes = await api.get('/parking/spots')
    allSpots.value = spotsRes.data.spots
    myParkingSpot.value = allSpots.value.find(s => s.user_id === user.value.id && s.status === 'occupied')

    // Hämta köposition
    const queueRes = await api.get('/queue/my-position')
    queueEntries.value = queueRes.data.queueEntries || []
  } catch (error) {
    console.error('Error fetching data:', error)
  }
  loading.value = false
}

const handleLogout = () => {
  authStore.logout()
  router.push('/')
}

const goToAdmin = () => {
  router.push('/admin')
}

const handleReleaseSpot = async () => {
  const confirmed = confirm(
    'Är du säker på att du vill säga upp din parkeringsplats?\n\n' +
    'OBS: Denna åtgärd är ej ångerbar.\n' +
    'Du kommer att förlora din plats och måste ställa dig i kö igen.'
  )

  if (!confirmed) return

  releasing.value = true
  try {
    await api.post(`/parking/spots/${myParkingSpot.value.id}/release`)
    await fetchData()
  } catch (error) {
    console.error('Error releasing spot:', error)
    alert('Kunde inte frigöra plats')
  }
  releasing.value = false
}

const handleJoinQueue = async (spotType) => {
  try {
    await api.post('/queue/join', { spotType })
    await fetchData()
  } catch (error) {
    console.error('Error joining queue:', error)
    alert(error.response?.data?.error || 'Kunde inte ställa dig i kön')
  }
}

const handleLeaveQueue = async (queueId) => {
  if (!confirm('Är du säker på att du vill lämna kön?')) return

  try {
    await api.post('/queue/leave', { queueId })
    await fetchData()
  } catch (error) {
    console.error('Error leaving queue:', error)
    alert('Kunde inte lämna kön')
  }
}

const isInQueue = (spotType) => {
  return queueEntries.value.some(e => e.spot_type === spotType || e.queue_type === spotType)
}

// Formatera telefonnummer för visning (46... -> 0...)
const formatPhone = (phone) => {
  if (!phone) return '-'
  const str = phone.toString()
  if (str.startsWith('46')) {
    return '0' + str.substring(2)
  }
  return str
}

// Formatera väntetid
const formatWaitTime = (months) => {
  if (!months || months <= 0) return 'Okänt'
  if (months < 1) return 'Mindre än 1 månad'
  if (months === 1) return 'Ca 1 månad'
  if (months < 12) return `Ca ${months} månader`
  const years = Math.floor(months / 12)
  const remainingMonths = months % 12
  if (remainingMonths === 0) {
    return years === 1 ? 'Ca 1 år' : `Ca ${years} år`
  }
  return years === 1 ? `Ca 1 år och ${remainingMonths} månader` : `Ca ${years} år och ${remainingMonths} månader`
}

const handleDeleteAccount = async () => {
  const confirmed = confirm(
    'Är du säker på att du vill ta bort ditt konto?\n\n' +
    'Detta kommer att:\n' +
    '• Ta bort dig från alla köer\n' +
    '• Frigöra din parkeringsplats om du har en\n' +
    '• Radera alla dina uppgifter\n\n' +
    'Denna åtgärd kan inte ångras!'
  )

  if (!confirmed) return

  deleting.value = true
  try {
    await api.delete('/auth/delete-account')
    authStore.logout()
    router.push('/')
  } catch (error) {
    console.error('Error deleting account:', error)
    alert(error.response?.data?.error || 'Kunde inte ta bort kontot')
  }
  deleting.value = false
}
</script>

<style scoped>
.dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.dashboard-header h1 {
  font-size: 2.0rem;
}

.card h2 {
  font-size: 1.8rem;
}

.user-info {
  margin-top: 20px;
}

.user-info p {
  margin-bottom: 16px;
  font-size: 1.4rem;
  line-height: 1.6;
}

.parking-info p {
  margin-bottom: 10px;
}

.queue-entry {
  padding: 15px;
  background: #f8f9fa;
  border-radius: 8px;
  margin-bottom: 10px;
}

.queue-entry.offer-sent {
  background: #e9ecef;
  border-left: 4px solid #ff9800;
}

.offer-status {
  margin-top: 12px;
}

.offer-badge {
  display: inline-block;
  background: #ff9800;
  color: white;
  padding: 6px 12px;
  border-radius: 20px;
  font-weight: 600;
  font-size: 0.9rem;
}

.offer-date {
  color: #666;
  font-size: 0.9rem;
  margin-top: 8px;
}

.offer-instruction {
  color: #333;
  font-size: 1rem;
  margin-top: 8px;
  font-style: italic;
}

.offer-info {
  color: #ff9800;
  font-weight: bold;
}

.wait-estimate {
  color: #666;
  font-size: 14px;
  margin: 8px 0;
}

.spot-row {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-top: 20px;
  margin-bottom: 20px;
}

.spot-number-ring {
  flex-shrink: 0;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: #f0f4ff;
  border: 3px solid #6366f1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.spot-number {
  font-size: 2rem;
  font-weight: 700;
  color: #4338ca;
}

.spot-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.spot-type-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 1.4rem;
  font-weight: 500;
  color: #333;
}

.spot-icon {
  width: 20px;
  height: 20px;
  color: #f59e0b;
}

.spot-status {
  font-size: 0.9rem;
  color: #2e7d32;
  font-weight: 500;
}

.btn-release {
  margin-top: 4px;
}

.no-parking-message {
  color: #666;
  margin-top: 20px;
  margin-bottom: 20px;
  font-size: 1.4rem;
  line-height: 1.6;
}

.parking-summary {
  display: flex;
  gap: 30px;
  margin-bottom: 20px;
  padding: 15px;
  background: #f8f9fa;
  border-radius: 8px;
}

.summary-item {
  font-size: 1.4rem;
  line-height: 1.6;
}

.queue-actions {
  display: flex;
  gap: 10px;
}

.queue-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.queue-type {
  font-weight: 600;
  font-size: 1.1rem;
}

.queue-position {
  background: #e3f2fd;
  color: #1565c0;
  padding: 6px 12px;
  border-radius: 20px;
  font-weight: 500;
}

.btn-small {
  padding: 8px 16px;
  font-size: 14px;
}

.btn-delete-account {
  margin-top: 20px;
  background-color: transparent;
  color: #dc3545;
  border: 1px solid #dc3545;
}

.btn-delete-account:hover:not(:disabled) {
  background-color: #dc3545;
  color: white;
}

.loading {
  text-align: center;
  padding: 40px;
  font-size: 1.2rem;
}

@media (max-width: 768px) {
  .dashboard-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 15px;
  }

  .parking-summary {
    flex-direction: column;
    gap: 10px;
  }

  .queue-actions {
    flex-direction: column;
  }

  .queue-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .spot-number-ring {
    width: 64px;
    height: 64px;
  }

  .spot-number {
    font-size: 1.8rem;
  }
}
</style>
