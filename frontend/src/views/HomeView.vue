<template>
  <div class="dashboard">
    <header class="app-header">
      <div class="brand">
        <span class="brand-icon">⬡</span>
        <div>
          <div class="brand-title">EMERCIT MONITOR</div>
          <div class="brand-sub">Система диагностики датчиков</div>
        </div>
      </div>
      <div class="header-right">
        <div class="live-indicator">
          <span class="pulse"></span>LIVE
        </div>
        <button @click="router.push('/alerts')" class="alerts-btn">
          📋 Журнал аномалий
        </button>
      </div>
    </header>

    <div class="stats-bar">
      <div class="stat">
        <div class="stat-num">{{ sensors.length }}</div>
        <div class="stat-label">ДАТЧИКОВ</div>
      </div>
      <div class="stat ok">
        <div class="stat-num">{{ sensors.filter(s => statusBadge(s) === 'badge-ok').length }}</div>
        <div class="stat-label">В НОРМЕ</div>
      </div>
      <div class="stat warning">
        <div class="stat-num">{{ sensors.filter(s => statusBadge(s) === 'badge-warning').length }}</div>
        <div class="stat-label">ВНИМАНИЕ</div>
      </div>
      <div class="stat critical">
        <div class="stat-num">{{ sensors.filter(s => statusBadge(s) === 'badge-critical').length }}</div>
        <div class="stat-label">КРИТИЧНО</div>
      </div>
      <div class="stat time-stat">
        <div class="stat-num time-num">{{ currentTime }}</div>
        <div class="stat-label">ВРЕМЯ СИСТЕМЫ</div>
      </div>
    </div>

    <div v-if="liveAlert" class="live-alert" :class="liveAlert.severity">
      <span class="alert-icon">{{ liveAlert.severity === 'critical' ? '🔴' : '🟡' }}</span>
      <span><strong>{{ liveAlert.sensorName }}</strong>: {{ liveAlert.message }}</span>
      <button @click="liveAlert = null">✕</button>
    </div>

    <div class="table-wrapper">
      <table class="sensors-table">
        <thead>
          <tr>
            <th>ДАТЧИК</th>
            <th>ТИП</th>
            <th>МЕСТОПОЛОЖЕНИЕ</th>
            <th>ЗНАЧЕНИЕ</th>
            <th>U ДЕНЬ</th>
            <th>U НОЧЬ</th>
            <th>GSM</th>
            <th>ОБНОВЛЕНО</th>
            <th>СТАТУС</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in sensors" :key="s.id"
              @click="goToSensor(s.id)" class="sensor-row"
              :class="{ 'row-critical': statusBadge(s) === 'badge-critical', 'row-warning': statusBadge(s) === 'badge-warning' }">
            <td><span class="sensor-name">{{ s.name }}</span></td>
            <td><span class="type-tag">{{ typeLabel(s.type) }}</span></td>
            <td class="location-cell">{{ s.location }}</td>
            <td><span class="value-num">{{ s.value ?? '—' }}</span> <span class="unit">{{ unitFor(s.type) }}</span></td>
            <td :class="voltageClass(s.voltage_day, s.voltage_min)">
              <span class="mono">{{ s.voltage_day ?? '—' }}</span>
            </td>
            <td :class="voltageClass(s.voltage_night, s.voltage_min)">
              <span class="mono">{{ s.voltage_night ?? '—' }}</span>
            </td>
            <td :class="signalClass(s.signal_level, s.signal_min)">
              <span class="mono">{{ s.signal_level != null ? s.signal_level + '%' : '—' }}</span>
            </td>
            <td class="mono time-cell">{{ formatTime(s.last_seen) }}</td>
            <td>
              <span class="status-badge" :class="statusBadge(s)">{{ statusLabel(s) }}</span>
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
import { io } from 'socket.io-client'

const router = useRouter()
const sensors = ref([])
const liveAlert = ref(null)
const currentTime = ref('')

const socket = io('http://172.19.55.159:3001')
socket.on('alert', (alert) => {
  liveAlert.value = alert
  loadSensors()
})

async function loadSensors() {
  const res = await axios.get('http://172.19.55.159:3001/api/sensors')
  sensors.value = res.data
}

onMounted(() => {
  loadSensors()
  setInterval(loadSensors, 30000)
  setInterval(() => {
    currentTime.value = new Date().toLocaleTimeString('ru-RU')
  }, 1000)
  currentTime.value = new Date().toLocaleTimeString('ru-RU')
})

function goToSensor(id: number) { router.push(`/sensor/${id}`) }
function typeLabel(type: string) {
  return { temperature: '🌡 Темп.', humidity: '💧 Влажн.', pressure: '📊 Давл.' }[type] ?? type
}
function unitFor(type: string) {
  return { temperature: '°C', humidity: '%', pressure: 'гПа' }[type] ?? ''
}
function formatTime(ts: string) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('ru-RU')
}
function voltageClass(v: number, min: number) {
  if (v == null) return ''
  if (v < min * 0.8) return 'cell-critical'
  if (v < min) return 'cell-warning'
  return 'cell-ok'
}
function signalClass(v: number, min: number) {
  if (v == null) return ''
  if (v < 10) return 'cell-critical'
  if (v < min) return 'cell-warning'
  return 'cell-ok'
}
function statusBadge(s: any) {
  if (!s.last_seen) return 'badge-unknown'
  const minutesSince = (Date.now() - new Date(s.last_seen).getTime()) / 60000
  if (minutesSince > 20) return 'badge-critical'
  if (parseInt(s.active_alerts) > 0) return 'badge-warning'
  return 'badge-ok'
}
function statusLabel(s: any) {
  if (!s.last_seen) return '⚪ Нет данных'
  const minutesSince = (Date.now() - new Date(s.last_seen).getTime()) / 60000
  if (minutesSince > 20) return '🔴 Нет связи'
  if (parseInt(s.active_alerts) > 0) return '🟡 Внимание'
  return '🟢 Норма'
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Rajdhani:wght@400;500;600;700&display=swap');

.dashboard {
  min-height: 100vh;
  background: #0a0e1a;
  color: #c8d6e5;
  font-family: 'Rajdhani', sans-serif;
  padding: 0;
}

.app-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: #0d1220;
  border-bottom: 1px solid #1e2d4a;
  position: sticky;
  top: 0;
  z-index: 10;
}

.brand { display: flex; align-items: center; gap: 12px; }
.brand-icon { font-size: 28px; color: #3b82f6; }
.brand-title { font-size: 20px; font-weight: 700; color: #e2e8f0; letter-spacing: 3px; }
.brand-sub { font-size: 11px; color: #4a6080; letter-spacing: 2px; text-transform: uppercase; }

.header-right { display: flex; align-items: center; gap: 16px; }

.live-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: #22c55e;
  letter-spacing: 2px;
}
.pulse {
  width: 8px; height: 8px;
  background: #22c55e;
  border-radius: 50%;
  animation: pulse 1.5s infinite;
}
@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.alerts-btn {
  padding: 8px 18px;
  background: transparent;
  color: #3b82f6;
  border: 1px solid #3b82f6;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'Rajdhani', sans-serif;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 1px;
  transition: all 0.2s;
}
.alerts-btn:hover { background: #3b82f6; color: white; }

.stats-bar {
  display: flex;
  gap: 1px;
  background: #1e2d4a;
  border-bottom: 1px solid #1e2d4a;
}
.stat {
  flex: 1;
  padding: 14px 20px;
  background: #0d1220;
  text-align: center;
}
.stat.ok { border-top: 2px solid #22c55e; }
.stat.warning { border-top: 2px solid #f59e0b; }
.stat.critical { border-top: 2px solid #ef4444; }
.stat-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 28px;
  font-weight: 700;
  color: #e2e8f0;
}
.stat.ok .stat-num { color: #22c55e; }
.stat.warning .stat-num { color: #f59e0b; }
.stat.critical .stat-num { color: #ef4444; }
.stat-label {
  font-size: 10px;
  color: #4a6080;
  letter-spacing: 2px;
  margin-top: 2px;
}
.time-num { font-size: 20px; }

.live-alert {
  margin: 16px 24px;
  padding: 12px 16px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
}
.live-alert.warning { background: rgba(245,158,11,0.1); border: 1px solid #f59e0b; }
.live-alert.critical { background: rgba(239,68,68,0.1); border: 1px solid #ef4444; }
.live-alert button { margin-left: auto; background: none; border: none; color: #4a6080; cursor: pointer; font-size: 16px; }

.table-wrapper { padding: 0 24px 24px; }

.sensors-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  margin-top: 16px;
}
.sensors-table th {
  background: #0d1220;
  color: #4a6080;
  padding: 10px 12px;
  text-align: left;
  font-size: 10px;
  letter-spacing: 2px;
  border-bottom: 1px solid #1e2d4a;
  font-family: 'JetBrains Mono', monospace;
}
.sensors-table td {
  padding: 12px 12px;
  border-bottom: 1px solid #111827;
}
.sensor-row {
  cursor: pointer;
  transition: background 0.15s;
}
.sensor-row:hover { background: #111827; }
.row-critical { background: rgba(239,68,68,0.05); }
.row-warning { background: rgba(245,158,11,0.05); }

.sensor-name {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 600;
  color: #60a5fa;
  font-size: 13px;
}
.type-tag {
  font-size: 12px;
  color: #7a90a8;
}
.location-cell { color: #7a90a8; font-size: 13px; }
.value-num {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 600;
  color: #e2e8f0;
  font-size: 15px;
}
.unit { color: #4a6080; font-size: 12px; }
.mono { font-family: 'JetBrains Mono', monospace; font-size: 13px; }
.time-cell { color: #4a6080; font-size: 12px; }

.cell-ok { color: #22c55e; }
.cell-warning { color: #f59e0b; }
.cell-critical { color: #ef4444; }

.status-badge {
  padding: 3px 10px;
  border-radius: 3px;
  font-size: 12px;
  font-weight: 600;
  font-family: 'Rajdhani', sans-serif;
  letter-spacing: 0.5px;
}
.badge-ok { background: rgba(34,197,94,0.15); color: #22c55e; border: 1px solid rgba(34,197,94,0.3); }
.badge-warning { background: rgba(245,158,11,0.15); color: #f59e0b; border: 1px solid rgba(245,158,11,0.3); }
.badge-critical { background: rgba(239,68,68,0.15); color: #ef4444; border: 1px solid rgba(239,68,68,0.3); }
.badge-unknown { background: rgba(100,116,139,0.15); color: #64748b; border: 1px solid rgba(100,116,139,0.3); }
</style>