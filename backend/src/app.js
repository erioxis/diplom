const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const cron = require('node-cron');
require('dotenv').config();

const pool = require('./db');
const { runDiagnostics } = require('./diagnostics');
const { runSimulator } = require('./simulator');
const { fetchThingSpeak } = require('./collector');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// --- API эндпоинты ---

// Все датчики с последним показанием
app.get('/api/sensors', async (req, res) => {
  const result = await pool.query(`
    SELECT s.*,
      r.value, r.voltage_day, r.voltage_night, r.signal_level,
      r.timestamp as last_seen,
      (SELECT COUNT(*) FROM alerts a 
       WHERE a.sensor_id = s.id AND a.acknowledged = false) as active_alerts
    FROM sensors s
    LEFT JOIN LATERAL (
      SELECT * FROM sensor_readings
      WHERE sensor_id = s.id
      ORDER BY timestamp DESC LIMIT 1
    ) r ON true
    ORDER BY s.id
  `);
  res.json(result.rows);
});

// История показаний одного датчика
app.get('/api/sensors/:id/readings', async (req, res) => {
  const { hours = 24 } = req.query;
  const result = await pool.query(`
    SELECT timestamp, value, voltage_day, voltage_night, signal_level
    FROM sensor_readings
    WHERE sensor_id = $1 AND timestamp > NOW() - INTERVAL '${parseInt(hours)} hours'
    ORDER BY timestamp ASC
  `, [req.params.id]);
  res.json(result.rows);
});

// Алерты
app.get('/api/alerts', async (req, res) => {
  const result = await pool.query(`
    SELECT a.*, s.name as sensor_name, s.location
    FROM alerts a
    JOIN sensors s ON s.id = a.sensor_id
    ORDER BY a.timestamp DESC
    LIMIT 100
  `);
  res.json(result.rows);
});

// Подтвердить алерт
app.patch('/api/alerts/:id/acknowledge', async (req, res) => {
  await pool.query('UPDATE alerts SET acknowledged = true WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

// Принять показания от реального датчика (или симулятора)
app.post('/api/readings', async (req, res) => {
  const { sensor_id, value, voltage_day, voltage_night, signal_level } = req.body;
  await pool.query(`
    INSERT INTO sensor_readings (sensor_id, value, voltage_day, voltage_night, signal_level)
    VALUES ($1, $2, $3, $4, $5)
  `, [sensor_id, value, voltage_day, voltage_night, signal_level]);
  res.json({ ok: true });
});

// Ручной запуск диагностики (для тестирования)
app.post('/api/diagnostics/run', async (req, res) => {
  await runDiagnostics(io)
  res.json({ ok: true, message: 'Диагностика выполнена' })
})

// Экспорт данных датчика в JSON
app.get('/api/sensors/:id/export', async (req, res) => {
  const { hours = 24 } = req.query
  const sensor = await pool.query('SELECT * FROM sensors WHERE id = $1', [req.params.id])
  const readings = await pool.query(`
    SELECT timestamp, value, voltage_day, voltage_night, signal_level
    FROM sensor_readings
    WHERE sensor_id = $1 AND timestamp > NOW() - INTERVAL '${parseInt(hours)} hours'
    ORDER BY timestamp ASC
  `, [req.params.id])
  const alerts = await pool.query(`
    SELECT * FROM alerts WHERE sensor_id = $1 ORDER BY timestamp DESC
  `, [req.params.id])

  res.json({
    sensor: sensor.rows[0],
    readings: readings.rows,
    alerts: alerts.rows,
    exported_at: new Date()
  })
})

// --- Планировщик ---

// Симулятор + диагностика каждые 10 минут
cron.schedule('*/10 * * * *', async () => {
  await runSimulator();
  await runDiagnostics(io);
});

// Коллектор внешних данных ThingSpeak — каждые 30 секунд
cron.schedule('*/30 * * * * *', async () => {
  await fetchThingSpeak()
})

// Socket.IO
io.on('connection', (socket) => {
  console.log('Клиент подключился:', socket.id);
});

// Старт
const PORT = process.env.PORT || 3001;
server.listen(PORT, async () => {
  console.log(`Backend запущен на http://localhost:${PORT}`);
  await runSimulator();
  await runDiagnostics(io);
  await fetchThingSpeak()
});