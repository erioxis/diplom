const pool = require('./db');

// Генерирует реалистичные тестовые данные
async function simulateReading(sensorId, type) {
  const base = { temperature: 25, humidity: 60, pressure: 1013 }[type] || 50;
  
  // Иногда симулируем проблемы для демонстрации
  const rand = Math.random();
  let value, voltageDay, voltageNight, signalLevel;

  if (rand < 0.10) {
    // 5% — застывшее значение (одно и то же)
    value = base;
    voltageDay = 13.5;
    voltageNight = 12.1;
    signalLevel = 75;
  } else if (rand < 0.18) {
    // 3% — низкое напряжение
    value = base + (Math.random() - 0.5) * 2;
    voltageDay = 8 + Math.random() * 2;   // ниже нормы!
    voltageNight = 7 + Math.random() * 2;
    signalLevel = 60;
  } else if (rand < 0.23) {
    // 2% — слабый сигнал
    value = base + (Math.random() - 0.5) * 2;
    voltageDay = 13.5;
    voltageNight = 12.0;
    signalLevel = Math.floor(Math.random() * 15); // почти нет сигнала
  } else {
    // Нормальная работа
    value = base + (Math.random() - 0.5) * 4;
    voltageDay = 13.5 + (Math.random() - 0.5) * 1;
    voltageNight = 12.0 + (Math.random() - 0.5) * 1;
    signalLevel = 60 + Math.floor(Math.random() * 40);
  }

  await pool.query(`
    INSERT INTO sensor_readings (sensor_id, value, voltage_day, voltage_night, signal_level)
    VALUES ($1, $2, $3, $4, $5)
  `, [sensorId, value.toFixed(2), voltageDay.toFixed(2), voltageNight.toFixed(2), signalLevel]);
}

async function runSimulator() {
  const sensors = await pool.query(
    'SELECT id, type FROM sensors WHERE name NOT LIKE \'EXT-%\''
  );
  for (const s of sensors.rows) {
    await simulateReading(s.id, s.type);
  }
  console.log(`[SIM] Записаны показания для ${sensors.rows.length} датчиков`);
}

module.exports = { runSimulator };
