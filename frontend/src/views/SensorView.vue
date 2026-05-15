<template>
  <div class="sensor-page">
    <div class="header">
      <button @click="router.push('/')" class="back-btn">← Назад</button>
      <div v-if="sensor">
        <h1>{{ sensor.name }} — {{ typeLabel(sensor.type) }}</h1>
        <p class="location">📍 {{ sensor.location }}</p>
        <button @click="exportCSV" class="export-btn">📥 Скачать CSV</button>
      </div>
    </div>

    <div class="cards" v-if="sensor">
      <div class="card" :class="voltageCardClass(sensor.voltage_day, sensor.voltage_min)">
        <div class="card-label">⚡ Напряжение день</div>
        <div class="card-value">{{ sensor.voltage_day ?? '—' }} В</div>
      </div>
      <div class="card" :class="voltageCardClass(sensor.voltage_night, sensor.voltage_min)">
        <div class="card-label">🌙 Напряжение ночь</div>
        <div class="card-value">{{ sensor.voltage_night ?? '—' }} В</div>
      </div>
      <div class="card" :class="signalCardClass(sensor.signal_level, sensor.signal_min)">
        <div class="card-label">📶 GSM сигнал</div>
        <div class="card-value">{{ sensor.signal_level ?? '—' }}%</div>
      </div>
      <div class="card">
        <div class="card-label">🕐 Последнее обновление</div>
        <div class="card-value small">{{ formatTime(sensor.last_seen) }}</div>
      </div>
    </div>

    <div class="period-switcher">
      <button
        v-for="h in [1, 6, 24, 72]"
        :key="h"
        :class="{ active: selectedHours === h }"
        @click="selectedHours = h; loadReadings()"
      >
        {{ h === 1 ? '1 час' : h === 6 ? '6 часов' : h === 24 ? '24 часа' : '3 дня' }}
      </button>
    </div>

    <div class="chart-container">
      <div class="chart-title">
        📈 Показания за {{ selectedHours === 1 ? '1 час' : selectedHours === 6 ? '6 часов' : selectedHours === 24 ? '24 часа' : '3 дня' }}
        <span class="chart-count">({{ readings.length }} записей)</span>
      </div>
      <apexchart
        v-if="chartSeries.length"
        :key="'readings-' + chartKey"
        type="line"
        height="300"
        :options="chartOptions"
        :series="chartSeries"
      />
      <div v-else class="no-data">Нет данных за выбранный период</div>
    </div>

    <div class="chart-container">
      <h3>Напряжение (В)</h3>
      <apexchart
        v-if="voltageChartSeries.length"
        :key="'voltage-' + chartKey"
        type="line"
        height="200"
        :options="voltageChartOptions"
        :series="voltageChartSeries"
      />
    </div>

    <div class="alerts-section">
      <h3>История аномалий</h3>
      <div v-if="alerts.length === 0" class="no-alerts">Аномалий не обнаружено ✅</div>
      <table v-else class="alerts-table">
        <thead>
          <tr>
            <th>Время</th>
            <th>Тип</th>
            <th>Серьёзность</th>
            <th>Описание</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in alerts" :key="a.id" :class="'row-' + a.severity">
            <td>{{ formatTime(a.timestamp) }}</td>
            <td>{{ alertTypeLabel(a.type) }}</td>
            <td>
              <span class="badge" :class="'badge-' + a.severity">
                {{ a.severity === 'critical' ? '🔴 Критично' : '🟡 Внимание' }}
              </span>
            </td>
            <td>{{ a.message }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import axios from 'axios'
import VueApexCharts from 'vue3-apexcharts'

const apexchart = VueApexCharts
const router = useRouter()
const route = useRoute()

const API = 'http://172.19.55.159:3001'

const sensor = ref<any>(null)
const readings = ref<any[]>([])
const alerts = ref<any[]>([])
const selectedHours = ref(24)
const chartKey = ref(0)

async function loadSensor() {
  const res = await axios.get(`${API}/api/sensors`)
  sensor.value = res.data.find((s: any) => s.id === parseInt(route.params.id as string))
}

async function loadReadings() {
  const res = await axios.get(`${API}/api/sensors/${route.params.id}/readings?hours=${selectedHours.value}`)
  readings.value = res.data
  chartKey.value++
}

async function loadAlerts() {
  const res = await axios.get(`${API}/api/alerts`)
  alerts.value = res.data.filter((a: any) => a.sensor_id === parseInt(route.params.id as string))
}

onMounted(async () => {
  await Promise.all([loadSensor(), loadReadings(), loadAlerts()])
})

const chartSeries = computed(() => {
  if (!readings.value.length) return []
  return [{
    name: 'Показание',
    data: readings.value.map(r => ({
      x: new Date(r.timestamp).getTime(),
      y: parseFloat(r.value)
    }))
  }]
})

const chartOptions = computed(() => ({
  chart: { id: 'readings', toolbar: { show: false }, animations: { enabled: false } },
  xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
  yaxis: { labels: { formatter: (v: number) => v.toFixed(1) } },
  stroke: { curve: 'smooth', width: 2 },
  colors: ['#2c7be5'],
  tooltip: { x: { format: 'dd.MM HH:mm' } },
  grid: { borderColor: '#eee' },
}))

const voltageChartSeries = computed(() => {
  if (!readings.value.length) return []
  return [
    {
      name: 'День',
      data: readings.value.map(r => ({
        x: new Date(r.timestamp).getTime(),
        y: parseFloat(r.voltage_day)
      }))
    },
    {
      name: 'Ночь',
      data: readings.value.map(r => ({
        x: new Date(r.timestamp).getTime(),
        y: parseFloat(r.voltage_night)
      }))
    }
  ]
})

const voltageChartOptions = computed(() => ({
  chart: { id: 'voltage', toolbar: { show: false }, animations: { enabled: false } },
  xaxis: { type: 'datetime', labels: { datetimeUTC: false } },
  yaxis: { labels: { formatter: (v: number) => v.toFixed(1) + 'В' }, min: 0 },
  stroke: { curve: 'smooth', width: 2 },
  colors: ['#f6c23e', '#858796'],
  tooltip: { x: { format: 'dd.MM HH:mm' } },
  grid: { borderColor: '#eee' },
}))

function typeLabel(type: string) {
  return { temperature: '🌡 Температура', humidity: '💧 Влажность', pressure: '📊 Давление' }[type] ?? type
}

function formatTime(ts: string) {
  if (!ts) return '—'
  return new Date(ts).toLocaleString('ru-RU')
}

function voltageCardClass(v: number, min: number) {
  if (v == null) return ''
  if (v < min * 0.8) return 'card-critical'
  if (v < min) return 'card-warning'
  return 'card-ok'
}

function signalCardClass(v: number, min: number) {
  if (v == null) return ''
  if (v < 10) return 'card-critical'
  if (v < min) return 'card-warning'
  return 'card-ok'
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

function exportCSV() {
  const rows = [
    ['Время', 'Значение', 'Напряжение день (В)', 'Напряжение ночь (В)', 'GSM сигнал (%)'],
    ...readings.value.map(r => [
      formatTime(r.timestamp),
      String(r.value).replace('.', ','),
      String(r.voltage_day).replace('.', ','),
      String(r.voltage_night).replace('.', ','),
      r.signal_level
    ])
  ]
  const csv = rows.map(r => r.join(';')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `sensor_${sensor.value?.name}_${new Date().toLocaleDateString('ru-RU')}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Rajdhani:wght@400;500;600;700&display=swap');

.sensor-page {
  min-height: 100vh;
  background: #0a0e1a;
  color: #c8d6e5;
  font-family: 'Rajdhani', sans-serif;
  padding: 0 0 40px;
}

.header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 24px;
  background: #0d1220;
  border-bottom: 1px solid #1e2d4a;
  position: sticky;
  top: 0;
  z-index: 10;
  margin-bottom: 24px;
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
  white-space: nowrap;
  transition: all 0.2s;
}
.back-btn:hover { border-color: #3b82f6; }

h1 { margin: 0 0 4px; font-size: 22px; color: #e2e8f0; letter-spacing: 1px; }
.location { margin: 0; color: #4a6080; font-size: 13px; letter-spacing: 1px; }

.export-btn {
  padding: 6px 14px;
  background: transparent;
  color: #22c55e;
  border: 1px solid #22c55e;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'Rajdhani', sans-serif;
  font-size: 13px;
  font-weight: 600;
  margin-top: 6px;
  transition: all 0.2s;
}
.export-btn:hover { background: #22c55e; color: #0a0e1a; }

.cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1px;
  background: #1e2d4a;
  margin: 0 24px 24px;
  border: 1px solid #1e2d4a;
  border-radius: 6px;
  overflow: hidden;
}
.card { background: #0d1220; padding: 16px 20px; border-top: 2px solid #1e2d4a; }
.card-ok { border-top-color: #22c55e; }
.card-warning { border-top-color: #f59e0b; }
.card-critical { border-top-color: #ef4444; }
.card-label { font-size: 10px; color: #4a6080; margin-bottom: 8px; letter-spacing: 2px; }
.card-value {
  font-family: 'JetBrains Mono', monospace;
  font-size: 22px;
  font-weight: 700;
  color: #e2e8f0;
}
.card-value.small { font-size: 13px; color: #7a90a8; }

.period-switcher { display: flex; gap: 8px; margin: 0 24px 16px; }
.period-switcher button {
  padding: 6px 18px;
  border: 1px solid #1e2d4a;
  background: transparent;
  color: #4a6080;
  border-radius: 3px;
  cursor: pointer;
  font-family: 'Rajdhani', sans-serif;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 1px;
  transition: all 0.2s;
}
.period-switcher button.active { background: #3b82f6; color: white; border-color: #3b82f6; }
.period-switcher button:hover:not(.active) { border-color: #3b82f6; color: #3b82f6; }

.chart-container {
  background: #0d1220;
  border: 1px solid #1e2d4a;
  border-radius: 6px;
  padding: 16px 20px;
  margin: 0 24px 16px;
}
.chart-container h3 { margin: 0 0 12px; font-size: 11px; color: #4a6080; letter-spacing: 2px; }
.chart-title { font-size: 11px; color: #4a6080; letter-spacing: 2px; margin-bottom: 12px; }
.chart-count { color: #1e2d4a; margin-left: 8px; }
.no-data { text-align: center; padding: 40px; color: #4a6080; letter-spacing: 2px; }

.alerts-section { margin: 0 24px; }
.alerts-section h3 { font-size: 11px; color: #4a6080; letter-spacing: 2px; margin-bottom: 12px; }
.no-alerts {
  color: #22c55e;
  padding: 20px;
  background: rgba(34,197,94,0.05);
  border: 1px solid rgba(34,197,94,0.2);
  border-radius: 4px;
  text-align: center;
  letter-spacing: 1px;
}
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
.badge { padding: 3px 10px; border-radius: 3px; font-size: 12px; font-weight: 600; }
.badge-warning { background: rgba(245,158,11,0.15); color: #f59e0b; border: 1px solid rgba(245,158,11,0.3); }
.badge-critical { background: rgba(239,68,68,0.15); color: #ef4444; border: 1px solid rgba(239,68,68,0.3); }
</style>