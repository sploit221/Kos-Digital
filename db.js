// db.js
require('dotenv').config();

async function queryD1(sql, params = []) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;

  if (!accountId || !databaseId || !apiToken) {
    throw new Error('Environment variable Cloudflare D1 belum lengkap!');
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql, params }),
  });

  const data = await response.json();

  if (!data.success) {
    console.error('D1 Error:', data.errors);
    throw new Error(data.errors?.[0]?.message || 'Gagal menjalankan query D1');
  }

  // Mengembalikan baris data (array)
  return data.result[0].results;
}

module.exports = { queryD1 };