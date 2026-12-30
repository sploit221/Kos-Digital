const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const { db } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, toInt } = require('../utils/validation');
const {
  TOUR_AREAS,
  TOUR_UPLOAD_DIR,
  MAX_FILE_SIZE,
  validateTourImage,
  buildTourFilename,
  toPublicImagePath,
  normalizeRoomType,
  getRoomTypesForSelect,
} = require('../utils/tour');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

// Pastikan folder upload ada
fs.mkdirSync(TOUR_UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
});

function redirectWith(res, targetPath, type, message) {
  const key = type === 'error' ? 'error' : 'msg';
  const separator = targetPath.includes('?') ? '&' : '?';
  return res.redirect(`${targetPath}${separator}${key}=${encodeURIComponent(message)}`);
}

function getSceneOrRedirect(id, res) {
  const scene = db.prepare('SELECT * FROM tour_scenes WHERE id = ?').get(id);
  if (!scene) {
    redirectWith(res, '/admin/tours', 'error', 'Scene tur tidak ditemukan.');
    return null;
  }
  return scene;
}

function deleteImageIfLocal(imagePath) {
  if (!imagePath || !imagePath.startsWith('/uploads/tour/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.join(TOUR_UPLOAD_DIR, filename);
  if (fs.existsSync(fullPath)) {
    try { fs.unlinkSync(fullPath); } catch { /* abaikan gagal hapus file */ }
  }
}

// Wrapper multer agar error upload tampil ramah dalam Bahasa Indonesia
function handleUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return redirectWith(res, req.originalUrl || '/admin/tours', 'error', 'Ukuran foto maksimal 10 MB.');
    }
    return redirectWith(res, req.originalUrl || '/admin/tours', 'error', 'Gagal mengunggah foto. Pastikan file valid.');
  });
}

router.get('/tours', (req, res) => {
  const scenes = db
    .prepare(
      `SELECT * FROM tour_scenes
       ORDER BY sort_order ASC, id ASC`
    )
    .all();
  res.render('admin/tours/index', {
    title: 'Tur Virtual 360°',
    pageScript: 'admin.js',
    active: 'tours',
    scenes,
    areas: TOUR_AREAS,
  });
});

router.get('/tours/create', (req, res) => {
  res.render('admin/tours/form', {
    title: 'Tambah Scene Tur Virtual',
    pageScript: 'admin.js',
    active: 'tours',
    scene: null,
    areas: TOUR_AREAS,
    roomTypes: getRoomTypesForSelect(db),
    formAction: '/admin/tours',
    submitLabel: 'Simpan Scene',
  });
});

router.post('/tours', handleUpload, (req, res) => {
  const roomType = normalizeRoomType(req.body.room_type);
  const area = cleanText(req.body.area, 60);
  const title = cleanText(req.body.title, 120);
  const sortOrder = Math.max(0, toInt(req.body.sort_order, 0));
  const isActive = req.body.is_active === '0' ? 0 : 1;

  if (!TOUR_AREAS.includes(area)) {
    return redirectWith(res, '/admin/tours/create', 'error', 'Area tur tidak valid.');
  }
  if (!title) {
    return redirectWith(res, '/admin/tours/create', 'error', 'Judul scene wajib diisi.');
  }

  const imageError = validateTourImage(req.file);
  if (imageError) {
    return redirectWith(res, '/admin/tours/create', 'error', imageError);
  }

  const filename = buildTourFilename(req.file.originalname);
  const fullPath = path.join(TOUR_UPLOAD_DIR, filename);

  // TODO: Resize gambar ke lebar maksimal 4096px sebelum disimpan agar ringan di HP.
  // Saat ini disimpan apa adanya karena belum ada paket image processing (mis. sharp).
  fs.writeFileSync(fullPath, req.file.buffer);

  db.prepare(
    `INSERT INTO tour_scenes (room_type, area, title, image_path, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(roomType, area, title, toPublicImagePath(filename), sortOrder, isActive);

  return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil ditambahkan.');
});

router.get('/tours/:id/edit', (req, res) => {
  const id = toInt(req.params.id);
  const scene = getSceneOrRedirect(id, res);
  if (!scene) return;

  res.render('admin/tours/form', {
    title: 'Ubah Scene Tur Virtual',
    pageScript: 'admin.js',
    active: 'tours',
    scene,
    areas: TOUR_AREAS,
    roomTypes: getRoomTypesForSelect(db),
    formAction: `/admin/tours/${scene.id}/update`,
    submitLabel: 'Simpan Perubahan',
  });
});

router.post('/tours/:id/update', handleUpload, (req, res) => {
  const id = toInt(req.params.id);
  const scene = getSceneOrRedirect(id, res);
  if (!scene) return;

  const roomType = normalizeRoomType(req.body.room_type);
  const area = cleanText(req.body.area, 60);
  const title = cleanText(req.body.title, 120);
  const sortOrder = Math.max(0, toInt(req.body.sort_order, scene.sort_order));
  const isActive = req.body.is_active === '0' ? 0 : 1;

  if (!TOUR_AREAS.includes(area)) {
    return redirectWith(res, `/admin/tours/${id}/edit`, 'error', 'Area tur tidak valid.');
  }
  if (!title) {
    return redirectWith(res, `/admin/tours/${id}/edit`, 'error', 'Judul scene wajib diisi.');
  }

  let imagePath = scene.image_path;
  if (req.file) {
    const imageError = validateTourImage(req.file);
    if (imageError) {
      return redirectWith(res, `/admin/tours/${id}/edit`, 'error', imageError);
    }
    const filename = buildTourFilename(req.file.originalname);
    const fullPath = path.join(TOUR_UPLOAD_DIR, filename);
    // TODO: Resize gambar ke lebar maksimal 4096px sebelum disimpan agar ringan di HP.
    fs.writeFileSync(fullPath, req.file.buffer);
    deleteImageIfLocal(scene.image_path);
    imagePath = toPublicImagePath(filename);
  }

  db.prepare(
    `UPDATE tour_scenes
     SET room_type = ?, area = ?, title = ?, image_path = ?, sort_order = ?, is_active = ?,
         updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(roomType, area, title, imagePath, sortOrder, isActive, id);

  return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil diperbarui.');
});

router.post('/tours/:id/toggle', (req, res) => {
  const id = toInt(req.params.id);
  const scene = getSceneOrRedirect(id, res);
  if (!scene) return;

  const nextActive = scene.is_active ? 0 : 1;
  db.prepare(
    "UPDATE tour_scenes SET is_active = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
  ).run(nextActive, id);

  return redirectWith(
    res,
    '/admin/tours',
    'success',
    nextActive ? 'Scene diaktifkan.' : 'Scene dinonaktifkan.'
  );
});

router.post('/tours/:id/move', (req, res) => {
  const id = toInt(req.params.id);
  const dir = req.body.direction === 'down' ? 'down' : 'up';
  const scene = getSceneOrRedirect(id, res);
  if (!scene) return;

  const neighbor = db
    .prepare(
      dir === 'up'
        ? `SELECT id, sort_order FROM tour_scenes
           WHERE sort_order < ? OR (sort_order = ? AND id < ?)
           ORDER BY sort_order DESC, id DESC LIMIT 1`
        : `SELECT id, sort_order FROM tour_scenes
           WHERE sort_order > ? OR (sort_order = ? AND id > ?)
           ORDER BY sort_order ASC, id ASC LIMIT 1`
    )
    .get(scene.sort_order, scene.sort_order, scene.id);

  if (neighbor) {
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE tour_scenes SET sort_order = ? WHERE id = ?').run(neighbor.sort_order, scene.id);
      db.prepare('UPDATE tour_scenes SET sort_order = ? WHERE id = ?').run(scene.sort_order, neighbor.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return res.redirect('/admin/tours');
});

router.post('/tours/:id/delete', (req, res) => {
  const id = toInt(req.params.id);
  const scene = getSceneOrRedirect(id, res);
  if (!scene) return;

  db.prepare('DELETE FROM tour_scenes WHERE id = ?').run(id);
  deleteImageIfLocal(scene.image_path);

  return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil dihapus.');
});

module.exports = router;
