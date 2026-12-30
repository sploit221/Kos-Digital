// Seeder terpisah untuk data contoh Tur Virtual 360.
// Jalankan manual: node db/seed-tour-scenes.js
// Aman: tidak menghapus data existing, hanya insert jika scene dengan area+title belum ada.

const { db } = require('./database');
const { TOUR_AREAS } = require('../utils/tour');

const demoScenes = TOUR_AREAS.map((area, index) => ({
  room_type: null,
  area,
  title: `Tur ${area}`,
  image_path: `/images/tour/scene-${index + 1}-${slugify(area)}.jpg`,
  sort_order: index + 1,
  is_active: 1,
}));

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function seedTourScenes() {
  const hasTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tour_scenes'")
    .get();
  if (!hasTable) {
    throw new Error('Tabel tour_scenes belum ada. Jalankan aplikasi sekali agar schema ter-init.');
  }

  const exists = db.prepare(
    'SELECT id FROM tour_scenes WHERE area = ? AND title = ? LIMIT 1'
  );
  const insert = db.prepare(
    `INSERT INTO tour_scenes (room_type, area, title, image_path, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  let inserted = 0;
  for (const scene of demoScenes) {
    if (exists.get(scene.area, scene.title)) continue;
    insert.run(scene.room_type, scene.area, scene.title, scene.image_path, scene.sort_order, scene.is_active);
    inserted += 1;
  }

  console.log(`Seed tour_scenes selesai. Ditambahkan: ${inserted}, dilewati: ${demoScenes.length - inserted}.`);
}

if (require.main === module) {
  seedTourScenes();
}

module.exports = { seedTourScenes, demoScenes };
