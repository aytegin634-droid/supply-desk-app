export default async function handler(req, res) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const r = await fetch(`${url}/rest/v1/app_settings?select=id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  res.status(200).json({ ok: r.ok, at: new Date().toISOString() });
}