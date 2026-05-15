const pool = require('./db');

async function seedHistory() {
  const sensors = await pool.query("SELECT id, type FROM sensors WHERE name NOT LIKE 'EXT-%'");
  
  const now = new Date();
  const startDate = new Date('2026-04-20T00:00:00');
  
  console.log('Генерируем исторические данные с 20 апреля...');
  
  for (const sensor of sensors.rows) {
    const base = { temperature: 25, humidity: 60, pressure: 1013 }[sensor.type] || 50;
    
    let current = new Date(startDate);
    let insertCount = 0;
    
    while (current < now) {
      const rand = Math.random();
      let value, voltageDay, voltageNight, signalLevel;

      // Симулируем постепенное "замирание" датчика H-501 начиная с 27 апреля
      // чтобы правило тренда сработало
      const isDecayingSensor = sensor.id === 5
      const daysSinceStart = (current - startDate) / (1000 * 60 * 60 * 24)
      const decayFactor = isDecayingSensor && daysSinceStart > 7
        ? Math.max(0.05, 1 - (daysSinceStart - 7) * 0.3)
        : 1

      if (rand < 0.08) {
        value = base
        voltageDay = 13.5
        voltageNight = 12.1
        signalLevel = 75
      } else if (rand < 0.15) {
        value = base + (Math.random() - 0.5) * 2
        voltageDay = 8 + Math.random() * 2
        voltageNight = 7 + Math.random() * 2
        signalLevel = 60
      } else if (rand < 0.20) {
        value = base + (Math.random() - 0.5) * 2
        voltageDay = 13.5
        voltageNight = 12.0
        signalLevel = Math.floor(Math.random() * 15)
      } else {
        value = base + (Math.random() - 0.5) * 4 * decayFactor
        voltageDay = 13.5 + (Math.random() - 0.5) * 1
        voltageNight = 12.0 + (Math.random() - 0.5) * 1
        signalLevel = 60 + Math.floor(Math.random() * 40)
      }

      await pool.query(`
        INSERT INTO sensor_readings (sensor_id, value, voltage_day, voltage_night, signal_level, timestamp)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [
        sensor.id,
        parseFloat(value.toFixed(2)),
        parseFloat(voltageDay.toFixed(2)),
        parseFloat(voltageNight.toFixed(2)),
        signalLevel,
        current.toISOString()
      ])

      insertCount++
      // каждые 10 минут
      current = new Date(current.getTime() + 10 * 60 * 1000)
    }
    
    console.log(`[${sensor.id}] ${sensor.type}: вставлено ${insertCount} записей`)
  }
  
  console.log('Готово! Исторические данные загружены.')
  await pool.end()
}

seedHistory().catch(console.error)