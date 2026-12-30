// db/database.js
const { queryD1 } = require('../db');

const db = {
  get: async (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    try {
      const results = await queryD1(sql, params || []);
      if (typeof callback === 'function') callback(null, results[0] || null);
      return results[0] || null;
    } catch (err) {
      if (typeof callback === 'function') callback(err);
      throw err;
    }
  },

  all: async (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    try {
      const results = await queryD1(sql, params || []);
      if (typeof callback === 'function') callback(null, results || []);
      return results || [];
    } catch (err) {
      if (typeof callback === 'function') callback(err);
      throw err;
    }
  },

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
      throw err;
    }
  },

  // Placeholder agar file lama yang masih memanggil db.prepare/exec tidak langsung crash saat boot
  exec: async (sql) => {
    return queryD1(sql, []);
  },
  prepare: (sql) => ({
    get: async (...params) => {
      const rows = await queryD1(sql, params);
      return rows[0] || null;
    },
    all: async (...params) => {
      return queryD1(sql, params);
    },
    run: async (...params) => {
      return queryD1(sql, params);
    },
  }),
};

module.exports = { db };