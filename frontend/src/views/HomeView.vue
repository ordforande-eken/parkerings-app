<template>
  <div class="home-view">
    <div class="container">
      <div class="hero">
        <h1>Eken Parkering</h1>
      </div>

      <div class="action-buttons">
        <router-link to="/login" class="btn-card">
          <div class="btn-icon">🚗</div>
          <h2>Har parkering</h2>
        </router-link>

        <router-link to="/login" class="btn-card">
          <div class="btn-icon">📋</div>
          <h2>Ingen parkering</h2>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
</script>

<style scoped>
.home-view {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
}

.hero {
  text-align: center;
  color: white;
  margin-bottom: 60px;
}

.hero h1 {
  font-size: 3rem;
  margin-bottom: 10px;
  font-weight: 700;
}

.subtitle {
  font-size: 1.2rem;
  opacity: 0.9;
}

.action-buttons {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 30px;
  max-width: 800px;
  margin: 0 auto;
}

.btn-card {
  background: white;
  border-radius: 16px;
  padding: 40px;
  text-decoration: none;
  color: inherit;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  transition: transform 0.2s, box-shadow 0.2s;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.btn-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 8px 24px rgba(0,0,0,0.15);
}

.btn-icon {
  font-size: 4rem;
  margin-bottom: 20px;
}

.btn-card h2 {
  font-size: 1.8rem;
  margin-bottom: 10px;
  color: #333;
}

.btn-card p {
  color: #666;
  font-size: 1rem;
}

@media (max-width: 768px) {
  .hero h1 {
    font-size: 2rem;
  }

  .action-buttons {
    grid-template-columns: 1fr;
  }

  .btn-card {
    padding: 30px 20px;
  }
}
</style>
