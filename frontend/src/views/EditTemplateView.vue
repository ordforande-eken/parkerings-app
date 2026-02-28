<template>
  <div class="edit-template-view">
    <div class="container">
      <header class="page-header">
        <h1>Redigera meddelandemall</h1>
        <button @click="router.back()" class="btn-secondary">Tillbaka</button>
      </header>

      <div class="card">
        <p class="template-help">
          Använd platshållare: <code>[NAMN]</code>, <code>[PLATS]</code>, <code>[TYP]</code>, <code>[KOD]</code>, <code>[DATUM]</code>, <code>[PLIST]</code> (lediga platser), <code>[NUMBER]</code> (platsnummer valt av mottagaren)
        </p>

        <div v-if="loading" class="loading">Laddar...</div>

        <template v-else>
          <textarea
            v-model="templateText"
            class="template-textarea"
            rows="10"
            placeholder="Skriv meddelandemall..."
          ></textarea>

          <div class="template-actions">
            <button @click="saveTemplate" :disabled="saving" class="btn-primary">
              {{ saving ? 'Sparar...' : 'Spara' }}
            </button>
            <button @click="resetTemplate" class="btn-secondary">Återställ standard</button>
          </div>

          <div v-if="successMsg" class="success-message">{{ successMsg }}</div>
          <div v-if="errorMsg" class="error-message">{{ errorMsg }}</div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import api from '../api/axios'

const router = useRouter()

const loading = ref(true)
const saving = ref(false)
const templateText = ref('')
const successMsg = ref('')
const errorMsg = ref('')

onMounted(async () => {
  try {
    const res = await api.get('/admin/message-template')
    templateText.value = res.data.template?.template_text || ''
  } catch (error) {
    console.error('Error fetching template:', error)
    errorMsg.value = 'Kunde inte hämta mallen'
  }
  loading.value = false
})

const saveTemplate = async () => {
  saving.value = true
  successMsg.value = ''
  errorMsg.value = ''
  try {
    await api.put('/admin/message-template', {
      template_text: templateText.value
    })
    successMsg.value = 'Mallen sparades!'
    setTimeout(() => { successMsg.value = '' }, 3000)
  } catch (error) {
    console.error('Error saving template:', error)
    errorMsg.value = error.response?.data?.error || 'Kunde inte spara mallen'
  }
  saving.value = false
}

const resetTemplate = () => {
  templateText.value = `Hej [NAMN]! En [TYP] erbjuds nu till dig.

Lediga platser: [PLIST]

Svara på meddelandet så här:
Ja, p-plats [NUMBER], [KOD] (Ersätt [NUMBER] med ett parkeringplatsnummer från listan ovan)

Svara NEJ [KOD] för att tacka nej.

Erbjudandet gäller till [DATUM].

Mvh Parkeringsgruppen`
}
</script>

<style scoped>
.edit-template-view {
  min-height: 100vh;
  background: #f5f5f5;
  padding: 20px;
}

.container {
  max-width: 700px;
  margin: 0 auto;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.page-header h1 {
  margin: 0;
}

.card {
  background: white;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.template-help {
  color: #666;
  font-size: 14px;
  margin-top: 0;
  margin-bottom: 15px;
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
  margin-bottom: 15px;
  box-sizing: border-box;
}

.template-textarea:focus {
  outline: none;
  border-color: #4CAF50;
}

.template-actions {
  display: flex;
  gap: 10px;
}

.loading {
  text-align: center;
  padding: 40px;
  color: #666;
}

.success-message {
  padding: 12px;
  background: #e8f5e9;
  border-radius: 8px;
  color: #2e7d32;
  margin-top: 15px;
}

.error-message {
  padding: 12px;
  background: #ffebee;
  border-radius: 8px;
  color: #c62828;
  margin-top: 15px;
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

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    gap: 15px;
    align-items: flex-start;
  }

  .template-actions {
    flex-direction: column;
  }

  .template-actions button {
    width: 100%;
  }
}
</style>
