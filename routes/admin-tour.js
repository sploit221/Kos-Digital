const express = require('express');
const multer = require('multer');
const { db } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, toInt } = require('../utils/validation');
const { uploadToSupabase, deleteFromSupabase } = require('../utils/supabase');
const {
  TOUR_AREAS,
  MAX_FILE_SIZE,
  validateTourImage,
  buildTourFilename,
  normalizeRoomType,
  getRoomTypesForSelect,
} = require('../utils/tour');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
});

function redirectWith(res, targetPath, type, message) {
  const key = type === 'error' ? 'error' : 'msg';
  const separator = targetPath.includes('?') ? '&' : '?';
  return res.redirect(`${targetPath}${separator}${key}=${encodeURIComponent(message)}`);
}

async function getSceneOrRedirect(id, res) {
  const scene = await db.prepare('SELECT * FROM tour_scenes WHERE id = ?').get(id);
  if (!scene) {
    redirectWith(res, '/admin/tours', 'error', 'Scene tur tidak ditemukan.');
    return null;
  }
  return scene;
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

router.get('/tours', async (req, res, next) => {
  try {
    const scenes = await db
      .prepare('SELECT * FROM tour_scenes ORDER BY sort_order ASC, id ASC')
      .all();
    res.render('admin/tours/index', {
      title: 'Tur Virtual 360°',
      pageScript: 'admin.js',
      active: 'tours',
      scenes: scenes || [],
      areas: TOUR_AREAS,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/tours/create', async (req, res, next) => {
  try {
    const roomTypes = await getRoomTypesForSelect(db);
    res.render('admin/tours/form', {
      title: 'Tambah Scene Tur Virtual',
      pageScript: 'admin.js',
      active: 'tours',
      scene: null,
      areas: TOUR_AREAS,
      roomTypes: Array.isArray(roomTypes) ? roomTypes : [],
      formAction: '/admin/tours',
      submitLabel: 'Simpan Scene',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/tours', handleUpload, async (req, res, next) => {
  try {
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
    const storagePath = `tour/${filename}`;
    const imageUrl = await uploadToSupabase(req.file.buffer, storagePath, req.file.mimetype);

    await db
      .prepare(
        `INSERT INTO tour_scenes (room_type, area, title, image_path, sort_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(roomType, area, title, imageUrl, sortOrder, isActive);

    return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil ditambahkan.');
  } catch (err) {
    next(err);
  }
});

router.get('/tours/:id/edit', async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    const scene = await getSceneOrRedirect(id, res);
    if (!scene) return;

    const roomTypes = await getRoomTypesForSelect(db);
    res.render('admin/tours/form', {
      title: 'Ubah Scene Tur Virtual',
      pageScript: 'admin.js',
      active: 'tours',
      scene,
      areas: TOUR_AREAS,
      roomTypes: Array.isArray(roomTypes) ? roomTypes : [],
      formAction: `/admin/tours/${scene.id}/update`,
      submitLabel: 'Simpan Perubahan',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/tours/:id/update', handleUpload, async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    const scene = await getSceneOrRedirect(id, res);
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
      const storagePath = `tour/${filename}`;
      imagePath = await uploadToSupabase(req.file.buffer, storagePath, req.file.mimetype);
      await deleteFromSupabase(scene.image_path);
    }

    await db
      .prepare(
        `UPDATE tour_scenes
         SET room_type = ?, area = ?, title = ?, image_path = ?, sort_order = ?, is_active = ?,
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      )
      .run(roomType, area, title, imagePath, sortOrder, isActive, id);

    return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil diperbarui.');
  } catch (err) {
    next(err);
  }
});

router.post('/tours/:id/toggle', async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    const scene = await getSceneOrRedirect(id, res);
    if (!scene) return;

    const nextActive = scene.is_active ? 0 : 1;
    await db
      .prepare(
        "UPDATE tour_scenes SET is_active = ?, updated_at = datetime('now', 'localtime') WHERE id = ?"
      )
      .run(nextActive, id);

    return redirectWith(
      res,
      '/admin/tours',
      'success',
      nextActive ? 'Scene diaktifkan.' : 'Scene dinonaktifkan.'
    );
  } catch (err) {
    next(err);
  }
});

router.post('/tours/:id/move', async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    const dir = req.body.direction === 'down' ? 'down' : 'up';
    const scene = await getSceneOrRedirect(id, res);
    if (!scene) return;

    const neighbor = await db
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
      await db
        .prepare('UPDATE tour_scenes SET sort_order = ? WHERE id = ?')
        .run(neighbor.sort_order, scene.id);
      await db
        .prepare('UPDATE tour_scenes SET sort_order = ? WHERE id = ?')
        .run(scene.sort_order, neighbor.id);
    }

    return res.redirect('/admin/tours');
  } catch (err) {
    next(err);
  }
});

router.post('/tours/:id/delete', async (req, res, next) => {
  try {
    const id = toInt(req.params.id);
    const scene = await getSceneOrRedirect(id, res);
    if (!scene) return;

    await db.prepare('DELETE FROM tour_scenes WHERE id = ?').run(id);
    await deleteFromSupabase(scene.image_path);

    return redirectWith(res, '/admin/tours', 'success', 'Scene tur virtual berhasil dihapus.');
  } catch (err) {
    next(err);
  }
});

module.exports = router;