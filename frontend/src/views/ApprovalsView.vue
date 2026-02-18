<template>
  <div class="approvals-view">
    <div class="container">
      <header class="page-header">
        <h1>Godkänn registreringar</h1>
        <button @click="router.push('/admin')" class="btn-secondary">
          Tillbaka till admin
        </button>
      </header>

      <div v-if="loading" class="loading">Laddar...</div>

      <div v-else-if="pendingUsers.length === 0" class="no-pending">
        <p>Inga väntande registreringar</p>
      </div>

      <div v-else class="card">
        <table class="approvals-table">
          <thead>
            <tr>
              <th>Namn</th>
              <th>Telefon</th>
              <th>E-post</th>
              <th>Registrerad</th>
              <th>Åtgärder</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in pendingUsers" :key="user.id">
              <td>{{ user.display_name }}</td>
              <td>{{ formatPhone(user.phone) }}</td>
              <td>{{ user.email || '-' }}</td>
              <td>{{ formatDate(user.created_at) }}</td>
              <td class="actions">
                <button
                  @click="approveUser(user)"
                  class="btn-approve"
                  :disabled="processing === user.id"
                >
                  Godkänn
                </button>
                <button
                  @click="rejectUser(user)"
                  class="btn-reject"
                  :disabled="processing === user.id"
                >
                  Avvisa
                </button>
              </td>
            </tr>
          </tbody>
        </table>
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
const pendingUsers = ref([])
const processing = ref(null)

onMounted(async () => {
  await fetchPendingUsers()
})

const fetchPendingUsers = async () => {
  loading.value = true
  try {
    const res = await api.get('/admin/pending-registrations')
    pendingUsers.value = res.data.users || []
  } catch (error) {
    console.error('Error fetching pending users:', error)
    alert('Kunde inte hämta väntande registreringar')
  }
  loading.value = false
}

const approveUser = async (user) => {
  if (!confirm(`Godkänn ${user.display_name}?`)) return

  processing.value = user.id
  try {
    const res = await api.post(`/admin/approve-registration/${user.id}`)
    if (res.data.success) {
      pendingUsers.value = pendingUsers.value.filter(u => u.id !== user.id)
      alert(res.data.message)
    }
  } catch (error) {
    console.error('Error approving user:', error)
    alert(error.response?.data?.error || 'Kunde inte godkänna registrering')
  }
  processing.value = null
}

const rejectUser = async (user) => {
  if (!confirm(`Avvisa och ta bort ${user.display_name}? Detta kan inte ångras.`)) return

  processing.value = user.id
  try {
    const res = await api.delete(`/admin/reject-registration/${user.id}`)
    if (res.data.success) {
      pendingUsers.value = pendingUsers.value.filter(u => u.id !== user.id)
      alert(res.data.message)
    }
  } catch (error) {
    console.error('Error rejecting user:', error)
    alert(error.response?.data?.error || 'Kunde inte avvisa registrering')
  }
  processing.value = null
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
  return new Date(dateStr).toLocaleDateString('sv-SE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<style scoped>
.approvals-view {
  padding: 20px;
  max-width: 1200px;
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
  color: #333;
}

.loading {
  text-align: center;
  padding: 40px;
  font-size: 1.2rem;
  color: #666;
}

.no-pending {
  text-align: center;
  padding: 60px 20px;
  background: #f8f9fa;
  border-radius: 12px;
  color: #666;
}

.no-pending p {
  font-size: 1.2rem;
  margin: 0;
}

.approvals-table {
  width: 100%;
  border-collapse: collapse;
}

.approvals-table th,
.approvals-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #eee;
}

.approvals-table th {
  background: #f8f9fa;
  font-weight: 600;
  color: #333;
}

.approvals-table tr:hover {
  background: #f8f9fa;
}

.actions {
  display: flex;
  gap: 8px;
}

.btn-approve {
  padding: 8px 16px;
  background-color: #4CAF50;
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
}

.btn-approve:hover:not(:disabled) {
  background-color: #45a049;
}

.btn-reject {
  padding: 8px 16px;
  background-color: #dc3545;
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
}

.btn-reject:hover:not(:disabled) {
  background-color: #c82333;
}

.btn-approve:disabled,
.btn-reject:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 15px;
  }

  .approvals-table {
    font-size: 14px;
  }

  .approvals-table th,
  .approvals-table td {
    padding: 8px;
  }

  .actions {
    flex-direction: column;
  }
}
</style>
