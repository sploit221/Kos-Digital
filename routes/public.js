const express = require('express');
const { db } = require('../db/database');
const { getPublicSummary } = require('../utils/settings');
const { getActiveScenesByRoomType } = require('../utils/tour');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const summary = await getPublicSummary();
    res.render('public/index', {
      title: 'Beranda',
      pageScript: 'public.js',
      summary,
      settings: summary.settings,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/api/public/summary', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    const data = await getPublicSummary();
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/api/public/tours', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const roomType = String(req.query.room_type || '').trim();
  try {
    const scenes = await getActiveScenesByRoomType(db, roomType);
    res.json({ ok: true, room_type: roomType, scenes: Array.isArray(scenes) ? scenes : [] });
  } catch {
    res.json({ ok: true, room_type: roomType, scenes: [] });
  }
});

router.get('/healthz', (req, res) => {
  res.json({ ok: true, uptime: process.uptime(), timestamp: new Date().toISOString() });
});

module.exports = router;