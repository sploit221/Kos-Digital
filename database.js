// db/database.js
const { queryD1 } = require('../db');

const db = {
  // Mengambil 1 baris data (dipakai untuk COUNT, login, detail kamar, dll.)
  get: async (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    try {
      const results = await queryD1(sql, params || []);
      if (typeof callback === 'function') callback(null, results[0] || null);
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  },

  // Mengambil banyak baris data (dipakai untuk daftar kamar, penghuni, maintenance, dll.)
  all: async (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    try {
      const results = await queryD1(sql, params || []);
      if (typeof callback === 'function') callback(null, results || []);
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  },

  // Menjalankan perintah INSERT, UPDATE, atau DELETE
  run: async (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    try {
      await queryD1(sql, params || []);
      if (typeof callback === 'function') callback(null);
    } catch (err) {
      if (typeof callback === 'function') callback(err);
    }
  }
};

module.exports = { db };