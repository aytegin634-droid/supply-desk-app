import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // eslint-disable-next-line no-console
  console.error("Заполните VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env");
}

export const supabase = createClient(url, anonKey);

// Логины сотрудников превращаем в технический e-mail для Supabase Auth
export const LOGIN_EMAIL_DOMAIN = "supplydesk.local";
export const loginToEmail = (login) =>
  `${login.trim().toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`;
