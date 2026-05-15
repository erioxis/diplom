<template>
  <div class="alerts-page">
    <header class="page-header">
      <button @click="router.push('/')" class="back-btn">← НАЗАД</button>
      <div class="page-title">
        <span class="title-icon">⚠</span>
        <div>
          <div class="title-main">ЖУРНАЛ АНОМАЛИЙ</div>
          <div class="title-sub">{{ alerts.length }} записей</div>
        </div>
      </div>
    </header>

    <div class="content">
      <div v-if="alerts.length === 0" class="no-alerts">
        <div class="no-alerts-icon">✓</div>
        <div>Аномалий не обнаружено</div>
      </div>

      <table v-else class="alerts-table">
        <thead>
          <tr>
            <th>ВРЕМЯ</th>
            <th>ДАТЧИК</th>
            <th>МЕСТОПОЛОЖЕНИЕ</th>
            <th>ТИП</th>
            <th>СЕРЬЁЗНОСТЬ</th>
            <th>ОПИСАНИЕ</th>
            <th>СТАТУС</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in alerts" :key="a.id" :class="'row-' + a.severity">
            <td class="mono time-cell">{{ formatTime(a.timestamp) }}</td>
            <td><span class="sensor-name">{{ a.sensor_name }}</span></td>
            <td class="location-cell">{{ a.location }}</td>
            <td>{{ alertTypeLabel(a.type) }}</td>
            <td>
              <span class="badge" :class="'badge-' + a.severity">
                {{ a.severity === 'critical' ? '🔴 Критично' : '🟡 Внимание' }}
              </span>
            </td>
            <td class="message-cell">{{ a.message }}</td>
            <td>
              <span v-if="a.acknowledged" class="ack">✓ Принято</span>
              <button v-else @click="acknowledge(a.id)" class="ack-btn">Принять</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import axios from 'axios'

const router = useRouter()
const API = 'http://172.19.55.159:3001'
const alerts = ref<any[]>([])

async function loadAlerts() {
  const res = await axios.get(`${API}/api/alerts`)
  alerts.value = res.data
}
async function acknowledge(id: number) {
  await axios.patch(`${API}/api/alerts/${id}/acknowledge`)
  await loadAlerts()
}
onMounted(loadAlerts)

function formatTime(ts: string) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('ru-RU')
}
function alertTypeLabel(type: string) {
  return {
    stuck: '🧊 Застывшее значение',
    low_voltage: '🔋 Низкое напряжение',
    no_signal: '📵 Нет связи',
    weak_signal: '📶 Слабый сигнал',
    spike: '⚡ Скачок значения',
    trend_failure: '📉 Тренд к отказу',
  }[type] ?? type
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Rajdhani:wght@400;500;600;700&display=swap');

.alerts-page {
  min-height: 100vh;
  background: #0a0e1a;
  color: #c8d6e5;
  font-family: 'Rajdhani', sans-serif;
}

.page-header {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 16px 24px;
  background: #0d1220;
  border-bottom: 1px solid #1e2d4a;
  position: sticky;
  top: 0;
  z-index: 10;
}

.back-btn {
  padding: 8px 16px;
  background: transparent;
  color: #3b82f6;
  border: 1px solid #1e2d4a;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'Rajdhani', sans-serif;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 1px;
  transition: all 0.2s;
}
.back-btn:hover { border-color: #3b82f6; }

.page-title { display: flex; align-items: center; gap: 12px; }
.title-icon { font-size: 24px; color: #f59e0b; }
.title-main { font-size: 20px; font-weight: 700; color: #e2e8f0; letter-spacing: 3px; }
.title-sub { font-size: 11px; color: #4a6080; letter-spacing: 2px; }

.content { padding: 24px; }

.no-alerts {
  text-align: center;
  padding: 60px;
  color: #22c55e;
  font-size: 18px;
  letter-spacing: 2px;
}
.no-alerts-icon { font-size: 48px; margin-bottom: 12px; }

.alerts-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.alerts-table th {
  background: #0d1220;
  color: #4a6080;
  padding: 10px 12px;
  text-align: left;
  font-size: 10px;
  letter-spacing: 2px;
  border-bottom: 1px solid #1e2d4a;
  font-family: 'JetBrains Mono', monospace;
}
.alerts-table td { padding: 11px 12px; border-bottom: 1px solid #111827; }

.row-critical { background: rgba(239,68,68,0.05); }
.row-warning { background: rgba(245,158,11,0.05); }

.mono { font-family: 'JetBrains Mono', monospace; }
.time-cell { color: #4a6080; font-size: 12px; }
.sensor-name { font-family: 'JetBrains Mono', monospace; color: #60a5fa; font-weight: 600; font-size: 13px; }
.location-cell { color: #7a90a8; font-size: 13px; }
.message-cell { color: #9ab0c8; font-size: 13px; max-width: 280px; }

.badge { padding: 3px 10px; border-radius: 3px; font-size: 12px; font-weight: 600; }
.badge-warning { background: rgba(245,158,11,0.15); color: #f59e0b; border: 1px solid rgba(245,158,11,0.3); }
.badge-critical { background: rgba(239,68,68,0.15); color: #ef4444; border: 1px solid rgba(239,68,68,0.3); }

.ack { color: #22c55e; font-size: 13px; font-weight: 600; }
.ack-btn {
  padding: 4px 12px;
  background: transparent;
  color: #3b82f6;
  border: 1px solid #3b82f6;
  border-radius: 3px;
  cursor: pointer;
  font-family: 'Rajdhani', sans-serif;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  transition: all 0.2s;
}
.ack-btn:hover { background: #3b82f6; color: white; }
</style>