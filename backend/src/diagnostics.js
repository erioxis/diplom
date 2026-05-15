const pool = require('./db');
const { sendAlert } = require('./telegram')

// Правило 1: застывшее значение
async function checkStuck(sensorId, minutes = 60, threshold = 0.1) {
  // Пропускаем внешние датчики
  const sensor = await pool.query('SELECT name FROM sensors WHERE id = $1', [sensorId])
  if (sensor.rows[0]?.name?.startsWith('EXT-')) return null

  const res = await pool.query(`
    SELECT value FROM sensor_readings
    WHERE sensor_id = $1 AND timestamp > NOW() - INTERVAL '${minutes} minutes'
    ORDER BY timestamp ASC
  `, [sensorId]);

  if (res.rows.length < 2) return null;

  const values = res.rows.map(r => parseFloat(r.value));
  const delta = Math.max(...values) - Math.min(...values);

  if (delta < threshold) {
    return {
      type: 'stuck',
      severity: 'warning',
      message: `Датчик не меняет показания уже ${minutes} мин (дельта: ${delta.toFixed(3)})`
    };
  }
  return null;
}

// Правило 2: низкое напряжение
async function checkVoltage(sensorId, voltageMin) {
  const res = await pool.query(`
    SELECT voltage_day, voltage_night FROM sensor_readings
    WHERE sensor_id = $1
    ORDER BY timestamp DESC LIMIT 1
  `, [sensorId]);

  if (!res.rows.length) return null;
  const { voltage_day, voltage_night } = res.rows[0];

  if (voltage_day !== null && voltage_day < voltageMin) {
    return {
      type: 'low_voltage',
      severity: voltage_day < voltageMin * 0.8 ? 'critical' : 'warning',
      message: `Низкое напряжение днём: ${voltage_day}В (мин: ${voltageMin}В)`
    };
  }
  if (voltage_night !== null && voltage_night < voltageMin) {
    return {
      type: 'low_voltage',
      severity: 'warning',
      message: `Низкое напряжение ночью: ${voltage_night}В (мин: ${voltageMin}В)`
    };
  }
  return null;
}

// Правило 3: нет сигнала GSM
async function checkSignal(sensorId, signalMin) {
  // Пропускаем внешние датчики — у них нет GSM
  const sensor = await pool.query('SELECT name FROM sensors WHERE id = $1', [sensorId])
  if (sensor.rows[0]?.name?.startsWith('EXT-')) return null

  const res = await pool.query(`
    SELECT signal_level, timestamp FROM sensor_readings
    WHERE sensor_id = $1
    ORDER BY timestamp DESC LIMIT 1
  `, [sensorId]);

  if (!res.rows.length) return null;
  const { signal_level, timestamp } = res.rows[0];

  const lastSeen = new Date(timestamp);
  const minutesSince = (Date.now() - lastSeen) / 60000;
  if (minutesSince > 20) {
    return {
      type: 'no_signal',
      severity: 'critical',
      message: `Нет данных от датчика уже ${Math.round(minutesSince)} мин`
    };
  }

  if (signal_level !== null && signal_level < signalMin) {
    return {
      type: 'weak_signal',
      severity: signal_level < 10 ? 'critical' : 'warning',
      message: `Слабый GSM сигнал: ${signal_level}% (мин: ${signalMin}%)`
    };
  }
  return null;
}

// Правило 4: резкий скачок (спайк)
async function checkSpikes(sensorId) {
  const res = await pool.query(`
    SELECT value FROM sensor_readings
    WHERE sensor_id = $1 AND timestamp > NOW() - INTERVAL '60 minutes'
    ORDER BY timestamp DESC
  `, [sensorId]);

  if (res.rows.length < 5) return null;

  const values = res.rows.map(r => parseFloat(r.value));
  const latest = values[0];
  const historicalValues = values.slice(1);
  const histMean = historicalValues.reduce((a, b) => a + b, 0) / historicalValues.length;
  const histStd = Math.sqrt(historicalValues.map(v => (v - histMean) ** 2).reduce((a, b) => a + b, 0) / historicalValues.length);

  if (histStd > 0 && Math.abs(latest - histMean) > 3 * histStd) {
    return {
      type: 'spike',
      severity: 'warning',
      message: `Аномальный скачок: ${latest.toFixed(2)} (среднее: ${histMean.toFixed(2)}, σ: ${histStd.toFixed(2)})`
    };
  }
  return null;
}

// Правило 5: тренд к отказу (амплитуда колебаний снижается)
async function checkTrend(sensorId) {
  // Пропускаем внешние датчики
  const sensor = await pool.query('SELECT name FROM sensors WHERE id = $1', [sensorId])
  if (sensor.rows[0]?.name?.startsWith('EXT-')) return null

  const res = await pool.query(`
    SELECT 
      DATE_TRUNC('day', timestamp) as day,
      MAX(value::numeric) - MIN(value::numeric) as amplitude
    FROM sensor_readings
    WHERE sensor_id = $1 AND timestamp > NOW() - INTERVAL '3 days'
    GROUP BY DATE_TRUNC('day', timestamp)
    ORDER BY day ASC
  `, [sensorId]);

  if (res.rows.length < 2) return null;

  const amplitudes = res.rows.map(r => parseFloat(r.amplitude));
  const first = amplitudes[0];
  const last = amplitudes[amplitudes.length - 1];

  if (first === 0) return null;

  const drop = (first - last) / first;

  if (drop >= 0.8) {
    return {
      type: 'trend_failure',
      severity: 'warning',
      message: `Амплитуда колебаний снизилась на ${Math.round(drop * 100)}% за 3 дня — датчик «замирает». Рекомендуется обслуживание.`
    };
  }
  return null;
}

// Запуск диагностики всех датчиков
async function runDiagnostics(io) {
  const sensors = await pool.query('SELECT * FROM sensors');

  for (const sensor of sensors.rows) {
    const checks = await Promise.all([
      checkStuck(sensor.id),
      checkVoltage(sensor.id, sensor.voltage_min),
      checkSignal(sensor.id, sensor.signal_min),
      checkSpikes(sensor.id),
      checkTrend(sensor.id),
    ]);

    for (const result of checks) {
      if (!result) continue;

      const existing = await pool.query(`
        SELECT id FROM alerts
        WHERE sensor_id = $1 AND type = $2
          AND timestamp > NOW() - INTERVAL '30 minutes'
      `, [sensor.id, result.type]);

      if (!existing.rows.length) {
        await pool.query(`
          INSERT INTO alerts (sensor_id, type, severity, message)
          VALUES ($1, $2, $3, $4)
        `, [sensor.id, result.type, result.severity, result.message]);

        await sendAlert(sensor.name, sensor.location, result.type, result.severity, result.message)

        if (io) {
          io.emit('alert', {
            sensorId: sensor.id,
            sensorName: sensor.name,
            ...result,
            timestamp: new Date()
          });
        }

        console.log(`[ALERT] ${sensor.name}: ${result.message}`);
      }
    }
  }
}

module.exports = { runDiagnostics, checkStuck, checkVoltage, checkSignal, checkSpikes, checkTrend };