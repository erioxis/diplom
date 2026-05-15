
-- Справочник датчиков
CREATE TABLE IF NOT EXISTS sensors (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,          -- "Т-101", "H-205"
    type VARCHAR(50) NOT NULL,           -- temperature, humidity, pressure
    location VARCHAR(200) NOT NULL,      -- "Цех №1, ул. Ленина 5"
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    voltage_min DECIMAL(5,2) DEFAULT 10.0,  -- минимально допустимое напряжение
    signal_min INTEGER DEFAULT 20,           -- минимальный уровень сигнала %
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Временные ряды показаний (TimescaleDB hypertable)
CREATE TABLE IF NOT EXISTS sensor_readings (
    id BIGSERIAL,
    sensor_id INTEGER NOT NULL REFERENCES sensors(id),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    value DECIMAL(10,4),                 -- показание датчика
    voltage_day DECIMAL(5,2),            -- напряжение днём (В)
    voltage_night DECIMAL(5,2),          -- напряжение ночью (В)
    signal_level INTEGER,                -- уровень GSM сигнала 0–100%
    status VARCHAR(20) DEFAULT 'ok'      -- ok / warning / critical
);

-- Превращаем в hypertable TimescaleDB
-- SELECT create_hypertable('sensor_readings', 'timestamp', if_not_exists => TRUE);

-- Индексы для быстрых запросов
CREATE INDEX IF NOT EXISTS idx_readings_sensor_time 
    ON sensor_readings(sensor_id, timestamp DESC);

-- Журнал аномалий
CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    sensor_id INTEGER NOT NULL REFERENCES sensors(id),
    type VARCHAR(50) NOT NULL,           -- stuck / out_of_range / spike / no_signal / low_voltage
    severity VARCHAR(20) NOT NULL,       -- warning / critical
    message TEXT NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    acknowledged BOOLEAN DEFAULT FALSE
);

-- Тестовые данные — датчики
INSERT INTO sensors (name, type, location, latitude, longitude, voltage_min, signal_min) VALUES
('Т-101', 'temperature', 'Склад А, ул. Промышленная 12', 55.7558, 37.6173, 11.0, 25),
('H-205', 'humidity',    'Цех №2, корп. Б',              55.7600, 37.6200, 10.5, 20),
('P-301', 'pressure',    'Насосная станция №1',           55.7520, 37.6100, 11.5, 30),
('T-402', 'temperature', 'Уличный периметр, ворота 3',   55.7580, 37.6250, 10.0, 15),
('H-501', 'humidity',    'Серверная комната',             55.7540, 37.6150, 12.0, 40);
