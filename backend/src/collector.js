const axios = require('axios')
const pool = require('./db')

// ThingSpeak канал 357142 — метеостанция Германия, живые данные
const THINGSPEAK_URL = 'https://api.thingspeak.com/channels/357142/feeds.json?results=1'

// ID датчиков в нашей БД
const SENSOR_ID_TEMP = 6
const SENSOR_ID_HUM = 7

async function fetchThingSpeak() {
  try {
    const res = await axios.get(THINGSPEAK_URL, { timeout: 10000 })
    const feeds = res.data.feeds

    if (!feeds || feeds.length === 0) {
      console.log('[COLLECTOR] Нет данных от ThingSpeak')
      return
    }

    const feed = feeds[feeds.length - 1]
    const timestamp = feed.created_at

    // field3 = температура, field5 = влажность
    const temp = parseFloat(feed.field3)
    const hum = parseFloat(feed.field5)

if (!isNaN(temp)) {
  // Не дублируем если такой timestamp уже есть
  const exists = await pool.query(
    'SELECT id FROM sensor_readings WHERE sensor_id = $1 AND timestamp = $2',
    [SENSOR_ID_TEMP, timestamp]
  )
  if (!exists.rows.length) {
    await pool.query(`
      INSERT INTO sensor_readings (sensor_id, value, voltage_day, voltage_night, signal_level, timestamp)
      VALUES ($1, $2, NULL, NULL, NULL, $3)
    `, [SENSOR_ID_TEMP, temp.toFixed(2), timestamp])
    console.log(`[COLLECTOR] Температура: ${temp}°C (${timestamp})`)
  }
}

if (!isNaN(hum)) {
  const exists = await pool.query(
    'SELECT id FROM sensor_readings WHERE sensor_id = $1 AND timestamp = $2',
    [SENSOR_ID_HUM, timestamp]
  )
  if (!exists.rows.length) {
    await pool.query(`
      INSERT INTO sensor_readings (sensor_id, value, voltage_day, voltage_night, signal_level, timestamp)
      VALUES ($1, $2, NULL, NULL, NULL, $3)
    `, [SENSOR_ID_HUM, hum.toFixed(2), timestamp])
    console.log(`[COLLECTOR] Влажность: ${hum}% (${timestamp})`)
  }
}

  } catch (err) {
    console.error('[COLLECTOR] Ошибка получения данных:', err.message)
  }
}

module.exports = { fetchThingSpeak }