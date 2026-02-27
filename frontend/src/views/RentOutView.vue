<template>
  <div class="rent-out-view">
    <div class="container">
      <header class="rent-out-header">
        <div class="header-info">
          <h1>Hyr ut plats {{ spot?.spot_number }}</h1>
          <span v-if="spot" class="spot-type-badge">{{ spot.type }}</span>
        </div>
        <button @click="router.push('/admin')" class="btn-secondary">Tillbaka</button>
      </header>

      <div v-if="loading" class="loading">Laddar...</div>

      <div v-else-if="!spot" class="error-message">
        <p>Kunde inte hitta parkeringsplatsen.</p>
        <button @click="router.push('/admin')" class="btn-primary">Tillbaka till admin</button>
      </div>

      <div v-else-if="spot.status === 'occupied'" class="error-message">
        <p>Denna plats är redan uthyrd.</p>
        <button @click="router.push('/admin')" class="btn-primary">Tillbaka till admin</button>
      </div>

      <div v-else class="rent-out-content">
        <!-- Kölista -->
        <div class="card queue-card">
          <h2>Kö för {{ spot.type === 'Carport' ? 'Carport' : 'Motorvärmare' }}</h2>

          <div v-if="queueLoading" class="loading">Laddar kö...</div>
          <div v-else-if="queueEntries.length === 0" class="empty-message">
            <p>Ingen står i kön för denna typ.</p>
          </div>
          <div v-else class="queue-list">
            <div
              v-for="entry in queueEntries"
              :key="entry.id"
              :class="['queue-item', { selected: selectedEntry?.id === entry.id, 'has-offer': entry.offer_sent_at }]"
              @click="selectEntry(entry)"
            >
              <div class="queue-position">{{ entry.position_in_queue }}</div>
              <div class="queue-info">
                <div class="queue-name">{{ entry.display_name || 'Namn saknas' }}</div>
                <div class="queue-phone">{{ formatPhone(entry.phone) }}</div>
                <div class="queue-date">I kön sedan {{ formatDate(entry.joined_at) }}</div>
              </div>
              <div v-if="entry.offer_sent_at" class="queue-offer-badge">
                Erbjudande skickat {{ formatDate(entry.offer_sent_at) }}
              </div>
            </div>
          </div>
        </div>

        <!-- Meddelandemall -->
        <div class="card template-card">
          <h2>Meddelandemall</h2>
          <p class="template-help">
            Använd platshållare: <code>[NAMN]</code>, <code>[PLATS]</code>, <code>[TYP]</code>, <code>[KOD]</code>, <code>[DATUM]</code>, <code>[PLIST]</code> (lediga platser)
          </p>

          <textarea
            v-model="messageTemplate"
            class="template-textarea"
            rows="8"
            placeholder="Skriv meddelandemall..."
          ></textarea>

          <div class="template-actions">
            <button @click="saveTemplate" :disabled="savingTemplate" class="btn-secondary">
              {{ savingTemplate ? 'Sparar...' : 'Spara mall' }}
            </button>
            <button @click="resetTemplate" class="btn-secondary">Återställ standard</button>
          </div>

          <div v-if="templateSaved" class="success-message">Mallen sparades!</div>
        </div>

        <!-- Skicka erbjudande -->
        <div class="card send-card">
          <h2>Skicka erbjudande</h2>

          <div v-if="!selectedEntry" class="select-prompt">
            <p>Välj en person från kön ovan för att skicka erbjudande.</p>
          </div>

          <div v-else class="selected-info">
            <div class="selected-person">
              <strong>Vald person:</strong> {{ selectedEntry.display_name || 'Namn saknas' }} ({{ formatPhone(selectedEntry.phone) }})
            </div>

            <div v-if="selectedEntry.offer_sent_at" class="warning-message">
              OBS: Denna person har redan ett aktivt erbjudande skickat {{ formatDate(selectedEntry.offer_sent_at) }}.
            </div>

            <button
              @click="sendOffer"
              :disabled="sending || selectedEntry.offer_sent_at"
              class="btn-primary btn-send"
            >
              {{ sending ? 'Skickar...' : 'Skicka erbjudande' }}
            </button>
          </div>

          <div v-if="sendSuccess" class="success-message">
            Erbjudande skickat! Kod: {{ lastOfferCode }}
          </div>

          <div v-if="sendError" class="error-message">
            {{ sendError }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import api from '../api/axios'

const router = useRouter()
const route = useRoute()

const loading = ref(true)
const queueLoading = ref(false)
const spot = ref(null)
const queueEntries = ref([])
const selectedEntry = ref(null)
const messageTemplate = ref('')
const defaultTemplate = ref('')

const savingTemplate = ref(false)
const templateSaved = ref(false)
const sending = ref(false)
const sendSuccess = ref(false)
const sendError = ref('')
const lastOfferCode = ref('')

onMounted(async () => {
  await fetchSpot()
  if (spot.value) {
    await Promise.all([
      fetchQueue(),
      fetchTemplate()
    ])

    // Förval av köpost om queueEntryId finns i query
    const queueEntryId = route.query.queueEntryId
    if (queueEntryId) {
      const preselected = queueEntries.value.find(e => e.id === parseInt(queueEntryId))
      if (preselected) {
        selectedEntry.value = preselected
      }
    }
  }
  loading.value = false
})

const fetchSpot = async () => {
  try {
    const spotId = route.params.spotId
    const res = await api.get('/parking/spots')
    const foundSpot = res.data.spots.find(s => s.id === parseInt(spotId))
    spot.value = foundSpot || null
  } catch (error) {
    console.error('Error fetching spot:', error)
    spot.value = null
  }
}

const fetchQueue = async () => {
  if (!spot.value) return
  queueLoading.value = true
  try {
    const type = spot.value.type === 'Carport' ? 'carport' : 'motorvarmare'
    const res = await api.get(`/queue/by-type/${type}`)
    queueEntries.value = res.data.queueEntries || []
  } catch (error) {
    console.error('Error fetching queue:', error)
    queueEntries.value = []
  }
  queueLoading.value = false
}

const fetchTemplate = async () => {
  try {
    const res = await api.get('/admin/message-template')
    messageTemplate.value = res.data.template?.template_text || ''
    defaultTemplate.value = messageTemplate.value
  } catch (error) {
    console.error('Error fetching template:', error)
  }
}

const selectEntry = (entry) => {
  if (selectedEntry.value?.id === entry.id) {
    selectedEntry.value = null
  } else {
    selectedEntry.value = entry
  }
  sendSuccess.value = false
  sendError.value = ''
}

const saveTemplate = async () => {
  savingTemplate.value = true
  templateSaved.value = false
  try {
    await api.put('/admin/message-template', {
      template_text: messageTemplate.value
    })
    templateSaved.value = true
    setTimeout(() => { templateSaved.value = false }, 3000)
  } catch (error) {
    console.error('Error saving template:', error)
    alert(error.response?.data?.error || 'Kunde inte spara mallen')
  }
  savingTemplate.value = false
}

const resetTemplate = () => {
  const defaultText = `Hej [NAMN]! En [TYP] (plats [PLATS]) erbjuds nu till dig.

Svara JA [KOD] för att acceptera.
Svara NEJ [KOD] för att tacka nej.

Erbjudandet gäller till [DATUM].

Mvh Parkeringsgruppen`
  messageTemplate.value = defaultText
}

const sendOffer = async () => {
  if (!selectedEntry.value || !spot.value) return

  sending.value = true
  sendSuccess.value = false
  sendError.value = ''

  try {
    const res = await api.post('/admin/send-manual-offer', {
      queueId: selectedEntry.value.id,
      spotId: spot.value.id,
      customMessage: messageTemplate.value || null
    })

    sendSuccess.value = true
    lastOfferCode.value = res.data.offerCode

    // Uppdatera kön för att visa det nya erbjudandet
    await fetchQueue()
    selectedEntry.value = null
  } catch (error) {
    console.error('Error sending offer:', error)
    sendError.value = error.response?.data?.error || 'Kunde inte skicka erbjudande'
  }

  sending.value = false
}

const formatPhone = (phone) => {
  if (!phone) return '-'
  const str = phone.toString()
  if (str.startsWith('46')) {
    return '0' + str.substring(2)
  }
  return str
}

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('sv-SE')
}
</script>

<style scoped>
.rent-out-view {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 20px;
}

.container {
  max-width: 900px;
  margin: 0 auto;
}

.rent-out-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 15px;
}

.header-info h1 {
  margin: 0;
}

.spot-type-badge {
  background: #2196F3;
  color: white;
  padding: 6px 12px;
  border-radius: 20px;
  font-size: 14px;
}

.rent-out-content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.card {
  background: white;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.card h2 {
  margin-top: 0;
  margin-bottom: 15px;
  font-size: 1.3rem;
  color: #333;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 15px;
  background: #f8f9fa;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  border: 2px solid transparent;
}

.queue-item:hover {
  background: #e8f5e9;
}

.queue-item.selected {
  background: #c8e6c9;
  border-color: #4CAF50;
}

.queue-item.has-offer {
  background: #fff3e0;
}

.queue-item.has-offer.selected {
  background: #ffe0b2;
  border-color: #ff9800;
}

.queue-position {
  width: 40px;
  height: 40px;
  background: #4CAF50;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  font-size: 18px;
  flex-shrink: 0;
}

.queue-item.has-offer .queue-position {
  background: #ff9800;
}

.queue-info {
  flex: 1;
}

.queue-name {
  font-weight: 600;
  color: #333;
}

.queue-phone {
  color: #666;
  font-size: 14px;
}

.queue-date {
  color: #999;
  font-size: 13px;
}

.queue-offer-badge {
  background: #ff9800;
  color: white;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.template-help {
  color: #666;
  font-size: 14px;
  margin-bottom: 10px;
}

.template-help code {
  background: #f0f0f0;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 13px;
}

.template-textarea {
  width: 100%;
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-family: inherit;
  font-size: 14px;
  resize: vertical;
  margin-bottom: 10px;
}

.template-textarea:focus {
  outline: none;
  border-color: #4CAF50;
}

.template-actions {
  display: flex;
  gap: 10px;
}

.select-prompt {
  color: #666;
  text-align: center;
  padding: 20px;
}

.selected-info {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.selected-person {
  padding: 12px;
  background: #e8f5e9;
  border-radius: 8px;
}

.warning-message {
  padding: 12px;
  background: #fff3e0;
  border-radius: 8px;
  color: #e65100;
}

.success-message {
  padding: 12px;
  background: #e8f5e9;
  border-radius: 8px;
  color: #2e7d32;
  margin-top: 10px;
}

.error-message {
  padding: 12px;
  background: #ffebee;
  border-radius: 8px;
  color: #c62828;
}

.btn-send {
  width: 100%;
  padding: 15px;
  font-size: 16px;
}

.loading {
  text-align: center;
  padding: 40px;
  color: #666;
}

.empty-message {
  text-align: center;
  padding: 30px;
  color: #666;
}

.btn-primary {
  background: #4CAF50;
  color: white;
  border: none;
  padding: 10px 20px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}

.btn-primary:hover:not(:disabled) {
  background: #45a049;
}

.btn-primary:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.btn-secondary {
  background: #f5f5f5;
  color: #333;
  border: 1px solid #ddd;
  padding: 10px 20px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}

.btn-secondary:hover:not(:disabled) {
  background: #e0e0e0;
}

.btn-secondary:disabled {
  color: #999;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .rent-out-header {
    flex-direction: column;
    gap: 15px;
    align-items: flex-start;
  }

  .header-info {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .header-info h1 {
    font-size: 1.5rem;
  }

  .queue-item {
    flex-wrap: wrap;
  }

  .queue-offer-badge {
    width: 100%;
    text-align: center;
    margin-top: 10px;
  }

  .template-actions {
    flex-direction: column;
  }

  .template-actions button {
    width: 100%;
  }
}
</style>
