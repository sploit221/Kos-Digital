// Seeder terpisah untuk data contoh kamar/tipe kamar.
// Jalankan manual: node db/seed-rooms.js
// Aman: HANYA insert jika tabel rooms kosong. Tidak menghapus/mengubah data existing.

const { db } = require('./database');

const demoRooms = [
  { room_number: 'A-01', room_type: 'Standard', floor: 1, monthly_price: 850000, status: 'kosong', notes: 'Kamar contoh standard lantai 1' },
  { room_number: 'A-02', room_type: 'Standard', floor: 1, monthly_price: 850000, status: 'terisi', notes: 'Kamar contoh standard terisi' },
  { room_number: 'A-03', room_type: 'Standard', floor: 1, monthly_price: 900000, status: 'kosong', notes: 'Kamar contoh standard' },
  { room_number: 'B-01', room_type: 'Deluxe', floor: 2, monthly_price: 1200000, status: 'kosong', notes: 'Kamar contoh deluxe' },
  { room_number: 'B-02', room_type: 'Deluxe', floor: 2, monthly_price: 1200000, status: 'maintenance', notes: 'Kamar contoh deluxe maintenance' },
  { room_number: 'C-01', room_type: 'Premium', floor: 3, monthly_price: 1500000, status: 'kosong', notes: 'Kamar contoh premium' },
];

function seedRooms() {
  const total = db.prepare('SELECT COUNT(*) AS total FROM rooms').get().total;
  if (total > 0) {
    console.log(`Tabel rooms sudah berisi ${total} data. Seeder dilewati agar tidak mengubah data existing.`);
    return;
  }

  const insert = db.prepare(
    `INSERT INTO rooms (room_number, room_type, floor, monthly_price, status, notes)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  // node:sqlite DatabaseSync tidak punya helper transaction() seperti better-sqlite3.
  db.exec('BEGIN');
  try {
    for (const room of demoRooms) {
      insert.run(room.room_number, room.room_type, room.floor, room.monthly_price, room.status, room.notes);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  console.log(`Seed rooms selesai. Ditambahkan ${demoRooms.length} kamar contoh.`);
}

if (require.main === module) {
  seedRooms();
}

module.exports = { seedRooms, demoRooms };
