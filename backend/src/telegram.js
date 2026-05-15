const TelegramBot = require('node-telegram-bot-api')

const bot = process.env.TELEGRAM_TOKEN
  ? new TelegramBot(process.env.TELEGRAM_TOKEN)
  : null

async function sendAlert(sensorName, location, type, severity, message) {
  if (!bot || !process.env.TELEGRAM_CHAT_ID) return

  const icon = severity === 'critical' ? '🔴' : '🟡'
  const typeLabels = {
    stuck: '🧊 Застывшее значение',
    low_voltage: '🔋 Низкое напряжение',
    no_signal: '📵 Нет связи',
    weak_signal: '📶 Слабый сигнал',
    spike: '⚡ Скачок значения',
    trend_failure: '📉 Тренд к отказу',
  }

  const text = [
    `${icon} *Аномалия обнаружена*`,
    ``,
    `*Датчик:* ${sensorName}`,
    `*Адрес:* ${location}`,
    `*Тип:* ${typeLabels[type] ?? type}`,
    `*Описание:* ${message}`,
    `*Время:* ${new Date().toLocaleString('ru-RU')}`,
  ].join('\n')

  try {
    await bot.sendMessage(process.env.TELEGRAM_CHAT_ID, text, {
      parse_mode: 'Markdown'
    })
    console.log(`[TG] Уведомление отправлено: ${sensorName}`)
  } catch (err) {
    console.error('[TG] Ошибка отправки:', err.message)
  }
}

module.exports = { sendAlert }