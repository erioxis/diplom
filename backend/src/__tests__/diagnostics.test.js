const { checkStuck, checkVoltage, checkSignal, checkSpikes, checkTrend } = require('../diagnostics');

// Мокаем pool чтобы не нужна реальная БД
jest.mock('../db', () => ({
  query: jest.fn()
}));
const pool = require('../db');

describe('checkStuck — застывшее значение', () => {
  test('возвращает алерт если значения не меняются', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { value: '25.00' },
        { value: '25.00' },
        { value: '25.00' },
        { value: '25.00' },
      ]
    });
    const result = await checkStuck(1);
    expect(result).not.toBeNull();
    expect(result.type).toBe('stuck');
    expect(result.severity).toBe('warning');
  });

  test('возвращает null если значения меняются нормально', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { value: '23.10' },
        { value: '24.50' },
        { value: '25.80' },
        { value: '24.20' },
      ]
    });
    const result = await checkStuck(1);
    expect(result).toBeNull();
  });

  test('возвращает null если данных меньше 2', async () => {
    pool.query.mockResolvedValue({ rows: [{ value: '25.00' }] });
    const result = await checkStuck(1);
    expect(result).toBeNull();
  });
});

describe('checkVoltage — низкое напряжение', () => {
  test('критический алерт если напряжение ниже 80% от минимума', async () => {
    pool.query.mockResolvedValue({
      rows: [{ voltage_day: '7.5', voltage_night: '6.8' }]
    });
    const result = await checkVoltage(1, 11.0);
    expect(result).not.toBeNull();
    expect(result.type).toBe('low_voltage');
    expect(result.severity).toBe('critical');
  });

  test('warning если напряжение чуть ниже минимума', async () => {
    pool.query.mockResolvedValue({
      rows: [{ voltage_day: '10.5', voltage_night: '12.0' }]
    });
    const result = await checkVoltage(1, 11.0);
    expect(result).not.toBeNull();
    expect(result.severity).toBe('warning');
  });

  test('null если напряжение в норме', async () => {
    pool.query.mockResolvedValue({
      rows: [{ voltage_day: '13.5', voltage_night: '12.0' }]
    });
    const result = await checkVoltage(1, 11.0);
    expect(result).toBeNull();
  });

  test('null если нет данных', async () => {
    pool.query.mockResolvedValue({ rows: [] });
    const result = await checkVoltage(1, 11.0);
    expect(result).toBeNull();
  });
});

describe('checkSignal — GSM сигнал', () => {
  test('критический алерт если сигнал меньше 10%', async () => {
    const recentTime = new Date(Date.now() - 5 * 60000).toISOString();
    pool.query.mockResolvedValue({
      rows: [{ signal_level: 5, timestamp: recentTime }]
    });
    const result = await checkSignal(1, 25);
    expect(result).not.toBeNull();
    expect(result.type).toBe('weak_signal');
    expect(result.severity).toBe('critical');
  });

  test('warning если сигнал ниже минимума но выше 10%', async () => {
    const recentTime = new Date(Date.now() - 5 * 60000).toISOString();
    pool.query.mockResolvedValue({
      rows: [{ signal_level: 15, timestamp: recentTime }]
    });
    const result = await checkSignal(1, 25);
    expect(result).not.toBeNull();
    expect(result.severity).toBe('warning');
  });

  test('критический алерт если нет данных более 20 минут', async () => {
    const oldTime = new Date(Date.now() - 25 * 60000).toISOString();
    pool.query.mockResolvedValue({
      rows: [{ signal_level: 80, timestamp: oldTime }]
    });
    const result = await checkSignal(1, 25);
    expect(result).not.toBeNull();
    expect(result.type).toBe('no_signal');
    expect(result.severity).toBe('critical');
  });

  test('null если сигнал в норме', async () => {
    const recentTime = new Date(Date.now() - 5 * 60000).toISOString();
    pool.query.mockResolvedValue({
      rows: [{ signal_level: 75, timestamp: recentTime }]
    });
    const result = await checkSignal(1, 25);
    expect(result).toBeNull();
  });
});

describe('checkSpikes — резкие скачки', () => {
test('возвращает алерт при аномальном скачке', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { value: '150.00' }, // последнее значение — скачок
        { value: '25.10' },
        { value: '24.90' },
        { value: '25.20' },
        { value: '24.80' },
        { value: '25.00' },
        { value: '25.10' },
        { value: '24.80' },
        { value: '25.30' },
        { value: '24.90' },
      ]
    });
    const result = await checkSpikes(1);
    expect(result).not.toBeNull();
    expect(result.type).toBe('spike');
  });

  test('null при нормальных колебаниях', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { value: '25.10' },
        { value: '24.90' },
        { value: '25.20' },
        { value: '24.80' },
        { value: '25.00' },
      ]
    });
    const result = await checkSpikes(1);
    expect(result).toBeNull();
  });

  test('null если данных меньше 5', async () => {
    pool.query.mockResolvedValue({
      rows: [{ value: '25.00' }, { value: '26.00' }]
    });
    const result = await checkSpikes(1);
    expect(result).toBeNull();
  });
});

describe('checkTrend — тренд к отказу', () => {
  test('возвращает алерт если амплитуда упала на 80%', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { day: '2026-04-27', amplitude: '5.00' },
        { day: '2026-04-28', amplitude: '2.00' },
        { day: '2026-04-29', amplitude: '0.80' },
      ]
    });
    const result = await checkTrend(1);
    expect(result).not.toBeNull();
    expect(result.type).toBe('trend_failure');
  });

  test('null если амплитуда в норме', async () => {
    pool.query.mockResolvedValue({
      rows: [
        { day: '2026-04-27', amplitude: '5.00' },
        { day: '2026-04-28', amplitude: '4.80' },
        { day: '2026-04-29', amplitude: '4.90' },
      ]
    });
    const result = await checkTrend(1);
    expect(result).toBeNull();
  });

  test('null если данных меньше 2 дней', async () => {
    pool.query.mockResolvedValue({
      rows: [{ day: '2026-04-29', amplitude: '5.00' }]
    });
    const result = await checkTrend(1);
    expect(result).toBeNull();
  });
});
