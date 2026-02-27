<template>
  <div class="admin-view">
    <div class="container">
      <header class="admin-header">
        <h1>Administration</h1>
        <div class="header-actions">
          <button @click="router.push('/dashboard')" class="btn-secondary">Tillbaka</button>
          <button @click="handleLogout" class="btn-secondary">Logga ut</button>
        </div>
      </header>

      <div class="admin-tabs">
        <button 
          v-for="tab in tabs" 
          :key="tab.id"
          @click="activeTab = tab.id"
          :class="['tab-button', { active: activeTab === tab.id }]"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="search-box">
        <input 
          v-model="searchTerm" 
          type="text" 
          placeholder="Sök på namn, telefon eller e-post..."
          class="search-input"
        />
        <button v-if="searchTerm" @click="searchTerm = ''" class="clear-search">✕</button>
      </div>

      <!-- Användare -->
      <div v-if="activeTab === 'users'" class="tab-content">
        <div class="card">
          <div class="card-header">
            <h2>Användare</h2>
            <button @click="showAddUserModal = true" class="btn-primary">Lägg till användare</button>
          </div>

          <div v-if="usersLoading" class="loading">Laddar...</div>
          <p v-else-if="filteredUsers.length === 0" class="empty-message">Inga användare hittades</p>
          <div v-else class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Namn</th>
                <th>Telefon</th>
                <th>E-post</th>
                <th>Park/Kö</th>
                <th>Åtgärder</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in filteredUsers" :key="user.id" :class="{ 'admin-row': user.is_superuser || user.is_admin }">
                <td>{{ user.display_name || '-' }}</td>
                <td>{{ formatPhone(user.phone) }}</td>
                <td>{{ user.email && user.email !== '-' ? user.email : '-' }}</td>
                <td>{{ getParkingOrQueue(user) }}</td>
                <td>
                  <button @click="editUser(user)" class="btn-small btn-secondary">Redigera</button>
                  <button 
                    v-if="!user.is_superuser" 
                    @click="deleteUser(user.id)" 
                    class="btn-small btn-danger"
                  >
                    Ta bort
                  </button>
                  <button 
                    v-if="authStore.isSuperuser && !user.is_superuser && !user.is_admin" 
                    @click="makeAdmin(user.id)" 
                    class="btn-small btn-primary"
                  >
                    Utse admin
                  </button>
                  <button 
                    v-if="authStore.isSuperuser && user.is_admin && !user.is_superuser" 
                    @click="removeAdmin(user.id)" 
                    class="btn-small btn-warning"
                  >
                    Ta bort admin
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <!-- Parkeringsplatser -->
      <div v-if="activeTab === 'parking'" class="tab-content">
        <div class="card">
          <h2>Parkeringsplatser</h2>
          <div v-if="spotsLoading" class="loading">Laddar...</div>
          <div v-else class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Plats</th>
                <th>Typ</th>
                <th>Status</th>
                <th>Hyresgäst</th>
                <th>Åtgärd</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="spot in filteredSpots" :key="spot.id" :class="{ 'greyed-out': isSpotGreyedOut(spot) }">
                <td>{{ spot.spot_number }}</td>
                <td>{{ spot.type }}</td>
                <td>
                  <span v-if="isSpotGreyedOut(spot)" class="badge badge-pending">
                    Erbjudande skickat
                  </span>
                  <span v-else :class="['badge', spot.status === 'occupied' ? 'badge-warning' : 'badge-success']">
                    {{ spot.status === 'occupied' ? 'Uthyrd' : 'Ledig' }}
                  </span>
                </td>
                <td>
                  <span v-if="isSpotGreyedOut(spot)" class="offer-pending-text">Erbjuden, väntar på svar</span>
                  <span v-else>{{ spot.display_name || (spot.renter_phone && spot.renter_phone !== 'Ledig' ? spot.renter_phone : '-') }}</span>
                </td>
                <td>
                  <button
                    v-if="spot.status === 'occupied'"
                    @click="releaseSpot(spot.id)"
                    class="btn-small btn-danger"
                  >
                    Säg upp
                  </button>
                  <template v-else>
                    <button
                      @click="openAssignModal(spot)"
                      class="btn-small btn-primary"
                      :disabled="isSpotGreyedOut(spot)"
                    >
                      Tilldela
                    </button>
                    <button
                      @click="goToRentOut(spot)"
                      class="btn-small btn-secondary"
                      :disabled="isSpotGreyedOut(spot)"
                    >
                      Hyr ut
                    </button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <!-- Kö -->
      <div v-if="activeTab === 'queue'" class="tab-content">
        <div class="card">
          <h2>Kö för Carport</h2>
          <div v-if="queueLoading" class="loading">Laddar...</div>
          <div v-else class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Köplats</th>
                <th>Namn</th>
                <th>Telefon</th>
                <th>Kö sedan</th>
                <th>Erbjudande</th>
                <th>Åtgärder</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(entry, index) in carportQueue" :key="entry.id" :class="{ 'row-offer-sent': entry.offer_sent_at }">
                <td><strong>{{ index + 1 }}</strong></td>
                <td>{{ entry.display_name || '-' }}</td>
                <td>{{ entry.phone }}</td>
                <td>{{ entry.joined_at ? new Date(entry.joined_at).toLocaleDateString('sv-SE') : '-' }}</td>
                <td>
                  <span v-if="entry.offer_sent_at" class="badge badge-warning">
                    Skickat {{ new Date(entry.offer_sent_at).toLocaleDateString('sv-SE') }}
                  </span>
                  <span v-else class="badge">Väntar</span>
                </td>
                <td>
                  <template v-if="entry.offer_sent_at">
                    <span class="offer-sent-text">Erbjudande skickat</span>
                  </template>
                  <template v-else>
                    <button @click="rentOutToQueueEntry(entry, 'Carport')" class="btn-small btn-primary">Hyr ut{{ nextAvailableSpotNumber('Carport') ? ` (plats ${nextAvailableSpotNumber('Carport')})` : '' }}</button>
                    <button v-if="authStore.isSuperuser" @click="editQueueEntry(entry)" class="btn-small btn-secondary">Redigera</button>
                    <button v-if="authStore.isSuperuser" @click="deleteQueueEntry(entry.id)" class="btn-small btn-danger">Ta bort</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
          <p v-if="carportQueue.length === 0" class="empty-message">Ingen i kön</p>
        </div>

        <div class="card">
          <h2>Kö för Motorvärmare</h2>
          <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Köplats</th>
                <th>Namn</th>
                <th>Telefon</th>
                <th>Kö sedan</th>
                <th>Erbjudande</th>
                <th>Åtgärder</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(entry, index) in motorvarmareQueue" :key="entry.id" :class="{ 'row-offer-sent': entry.offer_sent_at }">
                <td><strong>{{ index + 1 }}</strong></td>
                <td>{{ entry.display_name || '-' }}</td>
                <td>{{ entry.phone }}</td>
                <td>{{ entry.joined_at ? new Date(entry.joined_at).toLocaleDateString('sv-SE') : '-' }}</td>
                <td>
                  <span v-if="entry.offer_sent_at" class="badge badge-warning">
                    Skickat {{ new Date(entry.offer_sent_at).toLocaleDateString('sv-SE') }}
                  </span>
                  <span v-else class="badge">Väntar</span>
                </td>
                <td>
                  <template v-if="entry.offer_sent_at">
                    <span class="offer-sent-text">Erbjudande skickat</span>
                  </template>
                  <template v-else>
                    <button @click="rentOutToQueueEntry(entry, 'Motorvärmare')" class="btn-small btn-primary">Hyr ut{{ nextAvailableSpotNumber('Motorvärmare') ? ` (plats ${nextAvailableSpotNumber('Motorvärmare')})` : '' }}</button>
                    <button v-if="authStore.isSuperuser" @click="editQueueEntry(entry)" class="btn-small btn-secondary">Redigera</button>
                    <button v-if="authStore.isSuperuser" @click="deleteQueueEntry(entry.id)" class="btn-small btn-danger">Ta bort</button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
          <p v-if="motorvarmareQueue.length === 0" class="empty-message">Ingen i kön</p>
        </div>
      </div>

      <!-- Erbjudanden -->
      <div v-if="activeTab === 'offers'" class="tab-content">
        <div class="card">
          <h2>Aktiva erbjudanden</h2>
          <div v-if="queueLoading" class="loading">Laddar...</div>
          <div v-else-if="activeOffers.length === 0" class="empty-message">
            <p>Inga aktiva erbjudanden</p>
          </div>
          <div v-else class="table-wrapper">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Telefon</th>
                  <th>Plats</th>
                  <th>Typ</th>
                  <th>Skickat</th>
                  <th>Utgår</th>
                  <th>Kod</th>
                  <th>Åtgärder</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="offer in activeOffers" :key="offer.id">
                  <td>{{ offer.display_name || '-' }}</td>
                  <td>{{ formatPhone(offer.phone) }}</td>
                  <td><strong>{{ offer.spot_number }}</strong></td>
                  <td>{{ offer.spot_type }}</td>
                  <td>{{ formatDateTime(offer.offer_sent_at) }}</td>
                  <td>{{ formatDateTime(offer.offer_expires_at) }}</td>
                  <td><code>{{ offer.offer_text }}</code></td>
                  <td>
                    <button @click="manualAcceptOffer(offer)" class="btn-small btn-success">Ja</button>
                    <button @click="manualDeclineOffer(offer)" class="btn-small btn-warning">Nej</button>
                    <button @click="showOfferDetails(offer)" class="btn-small btn-secondary">Info</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h2>Besvarade erbjudanden</h2>
          <div v-if="respondedOffers.length === 0" class="empty-message">
            <p>Inga besvarade erbjudanden</p>
          </div>
          <div v-else class="table-wrapper">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Telefon</th>
                  <th>Typ</th>
                  <th>Svar</th>
                  <th>Skickat</th>
                  <th>Besvarat</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="offer in respondedOffers" :key="offer.id" :class="getOfferResponseClass(offer.offer_response)">
                  <td>{{ offer.display_name || '-' }}</td>
                  <td>{{ formatPhone(offer.phone) }}</td>
                  <td>{{ offer.queue_type }}</td>
                  <td>
                    <span :class="['badge', getOfferResponseBadgeClass(offer.offer_response)]">
                      {{ getOfferResponseText(offer.offer_response) }}
                    </span>
                  </td>
                  <td>{{ formatDateTime(offer.offer_sent_at) }}</td>
                  <td>{{ formatDateTime(offer.offer_responded_at) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Audit Log -->
      <div v-if="activeTab === 'audit'" class="tab-content">
        <div class="card">
          <h2>Ändringslogg</h2>
          <div v-if="auditLoading" class="loading">Laddar...</div>
          <div v-else class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Datum</th>
                <th>Användare</th>
                <th>Åtgärd</th>
                <th>Entitet</th>
                <th>Detaljer</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in filteredAuditLogs" :key="log.id">
                <td>{{ new Date(log.created_at).toLocaleString('sv-SE') }}</td>
                <td>{{ log.display_name || log.phone || '-' }}</td>
                <td>{{ log.action }}</td>
                <td>{{ log.entity_type }}</td>
                <td>
                  <button @click="showLogDetails(log)" class="btn-small btn-secondary">Visa</button>
                </td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <!-- Modals -->
      <div v-if="showAddUserModal" class="modal" @click.self="showAddUserModal = false">
        <div class="modal-content">
          <h2>Lägg till användare</h2>
          <div class="form-group">
            <label>Namn</label>
            <input v-model="newUser.display_name" type="text" placeholder="Förnamn Efternamn" />
          </div>
          <div class="form-group">
            <label>Telefonnummer</label>
            <input v-model="newUser.phone" type="tel" placeholder="0701234567" />
          </div>
          <div class="form-group">
            <label>E-post (valfritt)</label>
            <input v-model="newUser.email" type="email" placeholder="namn@example.com" />
          </div>
          <div class="modal-actions">
            <button @click="addUser" class="btn-primary">Lägg till</button>
            <button @click="showAddUserModal = false" class="btn-secondary">Avbryt</button>
          </div>
        </div>
      </div>

      <!-- Redigera användare modal -->
      <div v-if="showEditUserModal" class="modal" @click.self="showEditUserModal = false">
        <div class="modal-content">
          <h2>Redigera användare</h2>
          <div class="form-group">
            <label>Namn</label>
            <input v-model="editingUser.display_name" type="text" placeholder="Förnamn Efternamn" />
          </div>
          <div class="form-group">
            <label>Telefonnummer</label>
            <input v-model="editingUser.phone" type="tel" placeholder="0701234567" />
          </div>
          <div class="form-group">
            <label>E-post</label>
            <input v-model="editingUser.email" type="email" placeholder="namn@example.com" />
          </div>
          <div class="modal-actions">
            <button @click="saveUser" class="btn-primary">Spara</button>
            <button @click="showEditUserModal = false" class="btn-secondary">Avbryt</button>
          </div>
        </div>
      </div>

      <!-- Tilldela hyresgäst modal -->
      <div v-if="showAssignModal" class="modal" @click.self="closeAssignModal">
        <div class="modal-content">
          <h2>Tilldela hyresgäst till plats {{ assigningSpot?.spot_number }}</h2>
          <div class="form-group">
            <label>Sök användare</label>
            <input
              v-model="assignSearch"
              type="text"
              placeholder="Sök på namn, telefon eller e-post..."
              class="assign-search-input"
            />
          </div>
          <div class="assign-user-list">
            <div
              v-for="user in assignFilteredUsers"
              :key="user.id"
              @click="assignSelectedUserId = user.id"
              :class="['assign-user-item', { selected: assignSelectedUserId === user.id }]"
            >
              <div class="assign-user-name">{{ user.display_name || '-' }}</div>
              <div class="assign-user-details">{{ formatPhone(user.phone) }} {{ user.email && user.email !== '-' ? '· ' + user.email : '' }}</div>
            </div>
            <p v-if="assignFilteredUsers.length === 0" class="empty-message">Inga användare matchar sökningen</p>
          </div>
          <div class="modal-actions">
            <button @click="assignSpot" class="btn-primary" :disabled="!assignSelectedUserId">Tilldela</button>
            <button @click="closeAssignModal" class="btn-secondary">Avbryt</button>
          </div>
        </div>
      </div>

      <!-- Redigera köplats modal -->
      <div v-if="showEditQueueModal" class="modal" @click.self="showEditQueueModal = false">
        <div class="modal-content">
          <h2>Redigera köplats</h2>
          <div class="form-group">
            <label>Person</label>
            <input :value="editingQueue?.display_name || editingQueue?.phone" type="text" disabled />
          </div>
          <div class="form-group">
            <label>Kötyp</label>
            <select v-model="editingQueue.queue_type">
              <option value="Carport">Carport</option>
              <option value="Motorvärmare">Motorvärmare</option>
            </select>
          </div>
          <div class="form-group">
            <label>Kö sedan (datum)</label>
            <input v-model="editingQueue.joined_at_date" type="date" />
          </div>
          <div class="modal-actions">
            <button @click="saveQueueEntry" class="btn-primary">Spara</button>
            <button @click="showEditQueueModal = false" class="btn-secondary">Avbryt</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import api from '../api/axios'

const router = useRouter()
const authStore = useAuthStore()

const activeTab = ref('users')
const tabs = [
  { id: 'users', label: 'Användare' },
  { id: 'parking', label: 'Parkeringsplatser' },
  { id: 'queue', label: 'Kö' },
  { id: 'offers', label: 'Erbjudanden' },
  { id: 'audit', label: 'Ändringslogg' }
]

const users = ref([])
const spots = ref([])
const queueEntries = ref([])
const auditLogs = ref([])
const searchTerm = ref('')

// Sökfilter för användare
const filteredUsers = computed(() => {
  if (!searchTerm.value) return users.value
  const term = searchTerm.value.toLowerCase()
  return users.value.filter(u => 
    (u.display_name && u.display_name.toLowerCase().includes(term)) ||
    (u.phone && u.phone.toString().includes(term)) ||
    (u.phone && formatPhone(u.phone).includes(term)) ||
    (u.email && u.email.toLowerCase().includes(term))
  )
})

// Sökfilter för parkeringsplatser
const filteredSpots = computed(() => {
  if (!searchTerm.value) return spots.value
  const term = searchTerm.value.toLowerCase()
  return spots.value.filter(s => 
    (s.display_name && s.display_name.toLowerCase().includes(term)) ||
    (s.renter_phone && s.renter_phone.toString().includes(term)) ||
    (s.spot_number && s.spot_number.toString().includes(term))
  )
})

// Separera köerna per typ med sökfilter, sorterat efter datum (äldst först)
const carportQueue = computed(() => {
  let queue = queueEntries.value.filter(e => e.queue_type === 'Carport' || e.spot_type === 'Carport')
  if (searchTerm.value) {
    const term = searchTerm.value.toLowerCase()
    queue = queue.filter(e =>
      (e.display_name && e.display_name.toLowerCase().includes(term)) ||
      (e.phone && e.phone.toString().includes(term))
    )
  }
  // Sortera efter joined_at, äldst först
  return queue.sort((a, b) => new Date(a.joined_at) - new Date(b.joined_at))
})

const motorvarmareQueue = computed(() => {
  let queue = queueEntries.value.filter(e => e.queue_type === 'Motorvärmare' || e.spot_type === 'Motorvärmare')
  if (searchTerm.value) {
    const term = searchTerm.value.toLowerCase()
    queue = queue.filter(e =>
      (e.display_name && e.display_name.toLowerCase().includes(term)) ||
      (e.phone && e.phone.toString().includes(term))
    )
  }
  // Sortera efter joined_at, äldst först
  return queue.sort((a, b) => new Date(a.joined_at) - new Date(b.joined_at))
})

// Kolla om en specifik plats har ett aktivt erbjudande
const isSpotGreyedOut = (spot) => {
  if (spot.status === 'occupied') return false
  // Kolla om någon köpost har ett aktivt erbjudande för just denna plats
  return queueEntries.value.some(e =>
    e.offered_spot_id === spot.id &&
    e.offer_sent_at &&
    !e.offer_response
  )
}

// Aktiva erbjudanden (skickade men inte besvarade)
const activeOffers = computed(() => {
  return queueEntries.value
    .filter(e => e.offer_sent_at && !e.offer_response)
    .map(e => {
      const spot = spots.value.find(s => s.id === e.offered_spot_id)
      return {
        ...e,
        spot_number: spot?.spot_number || '-',
        spot_type: spot?.type || e.queue_type
      }
    })
    .sort((a, b) => new Date(a.offer_sent_at) - new Date(b.offer_sent_at))
})

// Besvarade erbjudanden (accepterade, nekade, utgångna, avbrutna)
const respondedOffers = ref([])

const fetchRespondedOffers = async () => {
  try {
    const res = await api.get('/admin/responded-offers')
    respondedOffers.value = res.data.offers || []
  } catch (error) {
    console.error('Error fetching responded offers:', error)
  }
}

// Sökfilter för audit log
const filteredAuditLogs = computed(() => {
  if (!searchTerm.value) return auditLogs.value
  const term = searchTerm.value.toLowerCase()
  return auditLogs.value.filter(l => 
    (l.display_name && l.display_name.toLowerCase().includes(term)) ||
    (l.phone && l.phone.toString().includes(term)) ||
    (l.action && l.action.toLowerCase().includes(term))
  )
})

const usersLoading = ref(false)
const spotsLoading = ref(false)
const queueLoading = ref(false)
const auditLoading = ref(false)

const showAddUserModal = ref(false)
const newUser = ref({ phone: '', email: '', display_name: '' })

onMounted(() => {
  fetchUsers()
  fetchSpots()
  fetchQueue()
  fetchRespondedOffers()
  fetchAuditLog()
})

const fetchUsers = async () => {
  usersLoading.value = true
  try {
    const res = await api.get('/admin/users')
    console.log('Users response:', res.data)
    users.value = res.data.users || []
  } catch (error) {
    console.error('Error fetching users:', error)
    alert('Kunde inte hämta användare: ' + (error.response?.data?.error || error.message))
  }
  usersLoading.value = false
}

const fetchSpots = async () => {
  spotsLoading.value = true
  try {
    const res = await api.get('/parking/spots')
    spots.value = res.data.spots
  } catch (error) {
    console.error('Error fetching spots:', error)
  }
  spotsLoading.value = false
}

const fetchQueue = async () => {
  queueLoading.value = true
  try {
    const res = await api.get('/queue/all')
    queueEntries.value = res.data.queueEntries || []
  } catch (error) {
    console.error('Error fetching queue:', error)
  }
  queueLoading.value = false
}

const fetchAuditLog = async () => {
  auditLoading.value = true
  try {
    const res = await api.get('/admin/audit-log')
    auditLogs.value = res.data.logs || []
  } catch (error) {
    console.error('Error fetching audit log:', error)
  }
  auditLoading.value = false
}

const addUser = async () => {
  try {
    await api.post('/admin/users', newUser.value)
    newUser.value = { phone: '', email: '', display_name: '' }
    showAddUserModal.value = false
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte lägga till användare')
  }
}

// Tilldela hyresgäst
const showAssignModal = ref(false)
const assigningSpot = ref(null)
const assignSearch = ref('')
const assignSelectedUserId = ref(null)

const assignFilteredUsers = computed(() => {
  if (!assignSearch.value) return users.value
  const term = assignSearch.value.toLowerCase()
  return users.value.filter(u =>
    (u.display_name && u.display_name.toLowerCase().includes(term)) ||
    (u.phone && u.phone.toString().includes(term)) ||
    (u.phone && formatPhone(u.phone).includes(term)) ||
    (u.email && u.email.toLowerCase().includes(term))
  )
})

const openAssignModal = (spot) => {
  assigningSpot.value = spot
  assignSearch.value = ''
  assignSelectedUserId.value = null
  showAssignModal.value = true
}

const closeAssignModal = () => {
  showAssignModal.value = false
  assigningSpot.value = null
  assignSelectedUserId.value = null
}

const assignSpot = async () => {
  if (!assigningSpot.value || !assignSelectedUserId.value) return
  try {
    await api.post(`/parking/spots/${assigningSpot.value.id}/assign`, {
      userId: assignSelectedUserId.value
    })
    closeAssignModal()
    fetchSpots()
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte tilldela parkeringsplats')
  }
}

const editingUser = ref(null)
const showEditUserModal = ref(false)

const editingQueue = ref(null)
const showEditQueueModal = ref(false)

const editUser = (user) => {
  editingUser.value = { 
    id: user.id,
    display_name: user.display_name || '',
    phone: formatPhone(user.phone),
    email: user.email && user.email !== '-' ? user.email : ''
  }
  showEditUserModal.value = true
}

const saveUser = async () => {
  if (!editingUser.value) return
  try {
    // Normalisera telefonnummer
    let phone = editingUser.value.phone
    if (phone) {
      phone = phone.replace(/\D/g, '')
      if (phone.startsWith('0')) {
        phone = '46' + phone.substring(1)
      }
    }
    
    await api.put(`/admin/users/${editingUser.value.id}`, {
      display_name: editingUser.value.display_name,
      phone: phone,
      email: editingUser.value.email || null
    })
    showEditUserModal.value = false
    editingUser.value = null
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte spara ändringar')
  }
}

const deleteUser = async (userId) => {
  if (!confirm('Är du säker på att du vill ta bort denna användare?')) return

  try {
    await api.delete(`/admin/users/${userId}`)
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte ta bort användare')
  }
}

const makeAdmin = async (userId) => {
  if (!confirm('Vill du utse denna användare till admin?')) return
  try {
    await api.post('/admin/admins', { userId })
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte utse admin')
  }
}

const removeAdmin = async (userId) => {
  if (!confirm('Vill du ta bort admin-behörighet från denna användare?')) return
  try {
    await api.delete(`/admin/admins/user/${userId}`)
    fetchUsers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte ta bort admin')
  }
}

// Köplats-redigering
const editQueueEntry = (entry) => {
  const joinedDate = entry.joined_at ? new Date(entry.joined_at).toISOString().split('T')[0] : ''
  editingQueue.value = {
    id: entry.id,
    display_name: entry.display_name,
    phone: entry.phone,
    queue_type: entry.queue_type || entry.spot_type,
    joined_at_date: joinedDate
  }
  showEditQueueModal.value = true
}

const saveQueueEntry = async () => {
  if (!editingQueue.value) return
  try {
    await api.put(`/queue/${editingQueue.value.id}`, {
      queue_type: editingQueue.value.queue_type,
      joined_at: editingQueue.value.joined_at_date
    })
    showEditQueueModal.value = false
    editingQueue.value = null
    fetchQueue()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte spara ändringar')
  }
}

const deleteQueueEntry = async (queueId) => {
  if (!confirm('Är du säker på att du vill ta bort denna köplats?')) return
  try {
    await api.delete(`/queue/${queueId}`)
    fetchQueue()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte ta bort köplats')
  }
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

// Visa parkering eller köplats
const getParkingOrQueue = (user) => {
  // Om användaren har en parkeringsplats, visa den
  if (user.parking_spot) {
    return user.parking_spot
  }
  
  // Om i carport-kö, visa C<position> (prioriteras)
  if (user.in_carport_queue) {
    return 'C' + user.carport_queue_pos
  }
  
  // Om i motorvärmare-kö, visa M<position>
  if (user.in_motor_queue) {
    return 'M' + user.motor_queue_pos
  }
  
  return '-'
}

const releaseSpot = async (spotId) => {
  const confirmed = confirm(
    'Är du säker på att du vill säga upp denna parkeringsplats?\n\n' +
    'OBS: Denna åtgärd är ej ångerbar.\n' +
    'Ett uppsägningsmail skickas till HSB.'
  )
  if (!confirmed) return

  try {
    await api.post(`/parking/spots/${spotId}/release`)
    fetchSpots()
    fetchQueue()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte frigöra plats')
  }
}

const nextAvailableSpotNumber = (queueType) => {
  const spotType = queueType === 'Carport' ? 'Carport' : 'Motorvärmare'
  const availableSpot = spots.value.find(s =>
    s.status === 'available' &&
    (s.type === spotType || s.type === queueType) &&
    !isSpotGreyedOut(s)
  )
  return availableSpot ? availableSpot.spot_number : null
}

const goToRentOut = (spot) => {
  router.push(`/admin/rent-out/${spot.id}`)
}

const rentOutToQueueEntry = (entry, queueType) => {
  // Hitta en ledig plats av rätt typ
  const spotType = queueType === 'Carport' ? 'Carport' : 'Motorvärmare'
  const availableSpot = spots.value.find(s =>
    s.status === 'available' &&
    (s.type === spotType || s.type === queueType)
  )

  if (!availableSpot) {
    alert(`Inga lediga ${queueType.toLowerCase()}-platser finns tillgängliga.`)
    return
  }

  // Navigera till uthyrningssidan med förval av köpost
  router.push(`/admin/rent-out/${availableSpot.id}?queueEntryId=${entry.id}`)
}

const showLogDetails = (log) => {
  const details = {
    old: log.old_values ? JSON.parse(log.old_values) : null,
    new: log.new_values ? JSON.parse(log.new_values) : null
  }
  alert(JSON.stringify(details, null, 2))
}

// Formatera datum och tid
const formatDateTime = (dateStr) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Hjälpfunktioner för erbjudandesvar
const getOfferResponseText = (response) => {
  const texts = {
    'JA': 'Accepterat',
    'NEJ': 'Nekat',
    'EXPIRED': 'Utgånget',
    'CANCELLED': 'Avbrutet',
    'JA_NO_SPOT': 'Accepterat (ingen plats)'
  }
  return texts[response] || response
}

const getOfferResponseBadgeClass = (response) => {
  const classes = {
    'JA': 'badge-success',
    'NEJ': 'badge-warning',
    'EXPIRED': 'badge-pending',
    'CANCELLED': 'badge-pending',
    'JA_NO_SPOT': 'badge-warning'
  }
  return classes[response] || ''
}

const getOfferResponseClass = (response) => {
  if (response === 'JA') return 'row-success'
  if (response === 'NEJ' || response === 'CANCELLED' || response === 'EXPIRED') return 'row-muted'
  return ''
}

// Manuellt acceptera erbjudande
const manualAcceptOffer = async (offer) => {
  if (!confirm(`Vill du manuellt acceptera erbjudandet för ${offer.display_name || offer.phone}?`)) return

  try {
    await api.post('/admin/manual-offer-response', {
      queueId: offer.id,
      response: 'JA'
    })
    alert('Erbjudandet har accepterats och platsen tilldelats.')
    fetchQueue()
    fetchSpots()
    fetchRespondedOffers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte acceptera erbjudandet')
  }
}

// Manuellt neka erbjudande
const manualDeclineOffer = async (offer) => {
  if (!confirm(`Vill du manuellt neka erbjudandet för ${offer.display_name || offer.phone}?`)) return

  try {
    await api.post('/admin/manual-offer-response', {
      queueId: offer.id,
      response: 'NEJ'
    })
    alert('Erbjudandet har nekats. Personen behåller sin plats i kön.')
    fetchQueue()
    fetchSpots()
    fetchRespondedOffers()
  } catch (error) {
    alert(error.response?.data?.error || 'Kunde inte neka erbjudandet')
  }
}

// Visa erbjudandedetaljer
const showOfferDetails = (offer) => {
  const details = `
Erbjudandedetaljer
==================
Person: ${offer.display_name || 'Okänt namn'}
Telefon: ${formatPhone(offer.phone)}
Plats: ${offer.spot_number}
Typ: ${offer.spot_type}
Kod: ${offer.offer_text}
Skickat: ${formatDateTime(offer.offer_sent_at)}
Utgår: ${formatDateTime(offer.offer_expires_at)}
Kö sedan: ${formatDateTime(offer.joined_at)}
  `.trim()
  alert(details)
}

const handleLogout = () => {
  authStore.logout()
  router.push('/')
}
</script>

<style scoped>
.admin-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.btn-approvals {
  position: relative;
  padding: 10px 20px;
  background-color: #17a2b8;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
}

.btn-approvals:hover {
  background-color: #138496;
}

.badge {
  position: absolute;
  top: -8px;
  right: -8px;
  background-color: #dc3545;
  color: white;
  border-radius: 50%;
  width: 22px;
  height: 22px;
  font-size: 12px;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
}

.admin-tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
  border-bottom: 2px solid #ddd;
}

.search-box {
  display: inline-flex;
  align-items: center;
  margin-bottom: 20px;
  position: relative;
  max-width: 400px;
  width: 100%;
}

.search-input {
  width: 100%;
  padding: 12px 40px 12px 16px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 16px;
}

.search-input:focus {
  outline: none;
  border-color: #4CAF50;
}

.clear-search {
  position: absolute;
  right: 10px;
  background: none;
  border: none;
  color: #999;
  font-size: 18px;
  cursor: pointer;
  padding: 5px;
}

.clear-search:hover {
  color: #333;
}

.tab-button {
  padding: 12px 24px;
  background: none;
  border: none;
  border-bottom: 3px solid transparent;
  cursor: pointer;
  font-size: 16px;
  color: #666;
}

.tab-button.active {
  color: #4CAF50;
  border-bottom-color: #4CAF50;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
}

.data-table th,
.data-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #ddd;
}

.data-table th {
  background: #f8f9fa;
  font-weight: 600;
}

.badge {
  display: inline-block;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 12px;
  background: #e0e0e0;
}

.badge-admin {
  background: #2196F3;
  color: white;
}

.badge-superuser {
  background: #f44336;
  color: white;
}

.badge-warning {
  background: #ff9800;
  color: white;
}

.row-offer-sent {
  background-color: #e9ecef !important;
}

.row-offer-sent td {
  color: #666;
}

.offer-sent-text {
  color: #ff9800;
  font-weight: 600;
  font-style: italic;
}

.badge-success {
  background: #4CAF50;
  color: white;
}

.admin-row {
  background: #ffebee;
}

.greyed-out {
  background: #f5f5f5;
  opacity: 0.7;
}

.greyed-out td {
  color: #999;
}

.badge-pending {
  background: #9e9e9e;
  color: white;
}

.offer-pending-text {
  color: #666;
  font-style: italic;
}

.row-success {
  background: #e8f5e9;
}

.row-muted {
  background: #f5f5f5;
  color: #888;
}

.btn-warning {
  background: #ff9800;
  color: white;
}

.btn-warning:hover {
  background: #f57c00;
}

.btn-success {
  background: #4CAF50;
  color: white;
}

.btn-success:hover {
  background: #45a049;
}

.empty-message {
  color: #666;
  font-style: italic;
  padding: 20px;
  text-align: center;
}

.btn-small {
  padding: 6px 12px;
  font-size: 14px;
  margin-right: 5px;
}

.modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: white;
  padding: 30px;
  border-radius: 12px;
  max-width: 500px;
  width: 90%;
}

.modal-content .form-group {
  margin-bottom: 15px;
}

.modal-content .form-group label {
  display: block;
  margin-bottom: 5px;
  font-weight: 500;
  color: #333;
}

.modal-content .form-group input {
  width: 100%;
}

.modal-actions {
  display: flex;
  gap: 10px;
}

.assign-search-input {
  width: 100%;
  padding: 10px 14px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 15px;
}

.assign-search-input:focus {
  outline: none;
  border-color: #4CAF50;
}

.assign-user-list {
  max-height: 300px;
  overflow-y: auto;
  border: 1px solid #ddd;
  border-radius: 8px;
  margin-bottom: 20px;
}

.assign-user-item {
  padding: 12px 14px;
  cursor: pointer;
  border-bottom: 1px solid #eee;
  transition: background 0.15s;
}

.assign-user-item:last-child {
  border-bottom: none;
}

.assign-user-item:hover {
  background: #f0f7f0;
}

.assign-user-item.selected {
  background: #e8f5e9;
  border-left: 3px solid #4CAF50;
}

.assign-user-name {
  font-weight: 600;
  color: #333;
}

.assign-user-details {
  font-size: 13px;
  color: #666;
  margin-top: 2px;
}

@media (max-width: 768px) {
  .admin-header {
    flex-direction: column;
    gap: 15px;
    align-items: flex-start;
  }

  .admin-header h1 {
    font-size: 1.5rem;
  }

  .header-actions {
    width: 100%;
    flex-wrap: wrap;
  }

  .header-actions button {
    flex: 1;
    min-width: 120px;
  }

  .admin-tabs {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    gap: 0;
    padding-bottom: 0;
  }

  .tab-button {
    padding: 10px 16px;
    font-size: 14px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .search-box {
    max-width: 100%;
  }

  .card {
    padding: 15px;
    margin-bottom: 15px;
  }

  .card h2 {
    font-size: 1.2rem;
  }

  /* Gör tabeller scrollbara horisontellt */
  .table-wrapper {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    margin: 0 -15px;
    padding: 0 15px;
  }

  .data-table {
    font-size: 13px;
    min-width: 600px;
  }

  .data-table th,
  .data-table td {
    padding: 8px 6px;
    white-space: nowrap;
  }

  .btn-small {
    padding: 5px 8px;
    font-size: 12px;
    margin-right: 3px;
    margin-bottom: 3px;
  }

  /* Stapla knappar i åtgärdskolumnen */
  .data-table td:last-child {
    white-space: normal;
  }

  .modal-content {
    padding: 20px;
    margin: 10px;
    max-height: 90vh;
    overflow-y: auto;
  }

  .modal-actions {
    flex-direction: column;
  }

  .modal-actions button {
    width: 100%;
  }

  .spots-grid {
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  }
}

/* Extra små skärmar */
@media (max-width: 480px) {
  .data-table {
    font-size: 12px;
    min-width: 500px;
  }

  .tab-button {
    padding: 8px 12px;
    font-size: 13px;
  }

  .btn-small {
    padding: 4px 6px;
    font-size: 11px;
  }
}
</style>
