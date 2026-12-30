const { createClient } = require('@supabase/supabase-js');

function getSupabaseClient() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diatur di Environment Variables.');
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getBucketName() {
  return process.env.SUPABASE_BUCKET_NAME || 'kos-digital-media';
}

async function uploadToSupabase(buffer, filePath, contentType) {
  const supabase = getSupabaseClient();
  const bucket = getBucketName();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, buffer, {
      contentType: contentType || 'image/jpeg',
      upsert: true,
    });

  if (error) {
    throw new Error(`Gagal upload ke Supabase Storage: ${error.message}`);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
}

async function deleteFromSupabase(publicUrl) {
  if (!publicUrl || !publicUrl.includes('/storage/v1/object/public/')) return;

  const bucket = getBucketName();
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return;

  const filePath = publicUrl.slice(idx + marker.length);
  if (!filePath) return;

  try {
    const supabase = getSupabaseClient();
    await supabase.storage.from(bucket).remove([filePath]);
  } catch {
    // Abaikan jika file sudah terhapus sebelumnya
  }
}

module.exports = { uploadToSupabase, deleteFromSupabase };