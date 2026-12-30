const path = require('node:path');

const TOUR_UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads', 'tour');
const TOUR_PUBLIC_PREFIX = '/uploads/tour/';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const TARGET_WIDTH = 4096;
const RATIO_TARGET = 2;
const RATIO_TOLERANCE = 0.15; // toleransi kecil sekitar 2:1

const TOUR_AREAS = [
  'Teras Depan',
  'Area Depan',
  'Kamar Tidur',
  'Kamar Mandi',
  'Dapur',
  'Area Belakang',
];

function normalizeRoomType(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text.slice(0, 80) : null;
}

function isAllowedMime(mime) {
  return ['image/jpeg', 'image/png'].includes(mime);
}

function isAllowedExt(filename) {
  return /\.(jpe?g|png)$/i.test(String(filename || ''));
}

// Baca dimensi gambar dari buffer JPEG/PNG tanpa dependency eksternal.
function readImageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;

  // PNG signature
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), type: 'png' };
  }

  // JPEG SOI
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset < buffer.length - 9) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSOF = (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      );
      const len = buffer.readUInt16BE(offset + 2);
      if (len < 2) return null;
      if (isSOF) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        return { width, height, type: 'jpeg' };
      }
      offset += 2 + len;
    }
  }

  return null;
}

function validateTourImage(file) {
  if (!file) return 'Foto panorama wajib diunggah.';
  if (!isAllowedMime(file.mimetype) || !isAllowedExt(file.originalname)) {
    return 'Format foto harus JPG, JPEG, atau PNG.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return 'Ukuran foto maksimal 10 MB.';
  }

  const dim = readImageDimensions(file.buffer);
  if (!dim || !dim.width || !dim.height) {
    return 'File gambar tidak valid atau tidak dapat dibaca.';
  }

  const ratio = dim.width / dim.height;
  if (Math.abs(ratio - RATIO_TARGET) > RATIO_TOLERANCE) {
    return `Rasio foto harus sekitar 2:1 (lebar:tinggi). Rasio saat ini ${ratio.toFixed(2)}:1.`;
  }

  return null;
}

function buildTourFilename(originalName) {
  const ext = path.extname(String(originalName || '')).toLowerCase() === '.png' ? '.png' : '.jpg';
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  return `tour-${stamp}-${rand}${ext}`;
}

function toPublicImagePath(filename) {
  return TOUR_PUBLIC_PREFIX + filename;
}

function getActiveScenesByRoomType(db, roomType) {
  const normalized = normalizeRoomType(roomType);
  const rows = db
    .prepare(
      `SELECT id, room_type, area, title, image_path, sort_order
       FROM tour_scenes
       WHERE is_active = 1 AND (room_type = ? OR room_type IS NULL OR room_type = '')
       ORDER BY CASE WHEN room_type = ? THEN 0 ELSE 1 END, sort_order ASC, id ASC`
    )
    .all(normalized, normalized);

  // Jika ada scene khusus tipe kamar, prioritaskan; jika tidak, pakai tur umum.
  const specific = rows.filter((r) => normalizeRoomType(r.room_type) === normalized);
  return specific.length > 0 ? specific : rows.filter((r) => !normalizeRoomType(r.room_type));
}

function getRoomTypesForSelect(db) {
  return db
    .prepare(
      `SELECT room_type, COUNT(*) AS total
       FROM rooms
       GROUP BY room_type
       ORDER BY room_type ASC`
    )
    .all();
}

module.exports = {
  TOUR_AREAS,
  TOUR_UPLOAD_DIR,
  TOUR_PUBLIC_PREFIX,
  MAX_FILE_SIZE,
  TARGET_WIDTH,
  normalizeRoomType,
  isAllowedMime,
  readImageDimensions,
  validateTourImage,
  buildTourFilename,
  toPublicImagePath,
  getActiveScenesByRoomType,
  getRoomTypesForSelect,
};
