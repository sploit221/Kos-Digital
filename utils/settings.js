const { db } = require('../db/database');
const { defaultSettings } = require('../db/seed');

function parseValue(value, fallback) {
  if (value == null) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

async function getSetting(key, fallback = null) {
  try {
    const row = await db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return parseValue(row ? row.value : null, fallback);
  } catch {
    return fallback;
  }
}

async function setSetting(key, value) {
  await db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, datetime('now', 'localtime'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now', 'localtime')`
  ).run(key, JSON.stringify(value));
}

async function getSettings() {
  const settings = {};
  for (const key of Object.keys(defaultSettings)) {
    settings[key] = await getSetting(key, defaultSettings[key]);
  }
  settings.rt_last_report = await getSetting('rt_last_report', null);
  return settings;
}

async function getPublicSettings() {
  const settings = await getSettings();
  return {
    profile: settings.kos_profile,
    facilities: settings.facilities,
    locations: settings.locations,
    security: settings.security,
    rules: settings.rules,
    rules_note: settings.rules_note,
  };
}

async function getRoomStats() {
  try {
    const rows = await db
      .prepare('SELECT status, COUNT(*) AS total FROM rooms GROUP BY status')
      .all();
    const stats = { total: 0, kosong: 0, terisi: 0, maintenance: 0 };
    for (const row of rows || []) {
      const key = String(row.status || '').toLowerCase();
      stats[key] = (stats[key] || 0) + Number(row.total || 0);
      stats.total += Number(row.total || 0);
    }
    return stats;
  } catch {
    return { total: 0, kosong: 0, terisi: 0, maintenance: 0 };
  }
}

async function getRoomTypes() {
  try {
    return (await db
      .prepare(
        `SELECT room_type,
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) = 'kosong' THEN 1 ELSE 0 END) AS available,
                MIN(COALESCE(NULLIF(monthly_price, 0), price, 0)) AS min_price,
                MAX(COALESCE(NULLIF(monthly_price, 0), price, 0)) AS max_price
         FROM rooms
         GROUP BY room_type
         ORDER BY min_price ASC`
      )
      .all()) || [];
  } catch {
    return [];
  }
}

async function getTourAvailability() {
  try {
    const rows = await db
      .prepare(
        `SELECT room_type, COUNT(*) AS total
         FROM tour_scenes
         WHERE is_active = 1
         GROUP BY room_type`
      )
      .all();
    const roomTypes = [];
    let hasGeneral = false;
    for (const row of rows || []) {
      const rt = row.room_type ? String(row.room_type).trim() : '';
      if (rt) roomTypes.push(rt);
      else hasGeneral = true;
    }
    return { roomTypes, hasGeneral };
  } catch {
    return { roomTypes: [], hasGeneral: false };
  }
}

async function getPublicSummary() {
  const [rooms, types, settings, tours] = await Promise.all([
    getRoomStats(),
    getRoomTypes(),
    getPublicSettings(),
    getTourAvailability(),
  ]);
  return {
    rooms,
    types,
    settings,
    tours,
    generated_at: new Date().toISOString(),
  };
}

module.exports = {
  getSetting,
  setSetting,
  getSettings,
  getPublicSettings,
  getRoomStats,
  getRoomTypes,
  getPublicSummary,
};