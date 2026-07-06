// Edge Function: admin-users
// Создание сотрудников, сброс пароля и удаление аккаунтов.
// Эти операции требуют service role, поэтому выполняются на сервере,
// с проверкой прав вызывающего (admin — всё; мастер-роли — только staff
// своего отдела с пересечением по филиалам).
//
// Деплой:  supabase functions deploy admin-users
// (или через Dashboard → Edge Functions → New function, вставить этот код)

import { createClient } from "npm:@supabase/supabase-js@2";

const LOGIN_EMAIL_DOMAIN = "supplydesk.local";
const PWD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // без I, O, 0, 1
const genPassword = (len = 8) =>
  Array.from({ length: len }, () =>
    PWD_ALPHABET[Math.floor(Math.random() * PWD_ALPHABET.length)]).join("");

const MASTER_ROLES = ["chef", "head_barista", "hall_admin"];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const svc = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // --- Кто вызывает? ---
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace("Bearer ", "");
  const { data: userData, error: authError } = await svc.auth.getUser(jwt);
  if (authError || !userData?.user) return json({ error: "Не авторизован" }, 401);

  const { data: caller } = await svc
    .from("profiles").select("*").eq("id", userData.user.id).single();
  if (!caller) return json({ error: "Профиль вызывающего не найден" }, 403);

  const isAdmin = caller.role === "admin";
  const isMaster = MASTER_ROLES.includes(caller.role);
  if (!isAdmin && !isMaster) return json({ error: "Недостаточно прав" }, 403);

  const branchOverlap = (a: string[], b: string[]) =>
    (a || []).some((x) => (b || []).includes(x));

  let body: { action?: string; payload?: Record<string, unknown> };
  try { body = await req.json(); } catch { return json({ error: "Некорректный запрос" }, 400); }
  const { action, payload = {} } = body;

  try {
    // ============ CREATE ============
    if (action === "create") {
      const { name, login, role, department, branchIds } = payload as {
        name: string; login: string; role: string;
        department: string | null; branchIds: string[];
      };
      if (!name?.trim() || !login?.trim() || !role) {
        return json({ error: "Заполните имя, логин и роль" }, 400);
      }
      // Права: мастер может создавать только staff своего отдела на своих филиалах
      if (!isAdmin) {
        if (role !== "staff") return json({ error: "Вы можете создавать только сотрудников (staff)" }, 403);
        if (department !== caller.department) return json({ error: "Только сотрудников своего отдела" }, 403);
        if (!branchIds?.every((b: string) => caller.branch_ids.includes(b))) {
          return json({ error: "Только на своих филиалах" }, 403);
        }
      }
      const cleanLogin = login.trim().toLowerCase();
      const { data: existing } = await svc
        .from("profiles").select("id").eq("login", cleanLogin).maybeSingle();
      if (existing) return json({ error: "Этот логин уже занят" }, 409);

      const password = genPassword();
      const { data: created, error: createErr } = await svc.auth.admin.createUser({
        email: `${cleanLogin}@${LOGIN_EMAIL_DOMAIN}`,
        password,
        email_confirm: true,
        user_metadata: { name: name.trim(), login: cleanLogin },
      });
      if (createErr) return json({ error: createErr.message }, 400);

      const { error: profErr } = await svc.from("profiles").insert({
        id: created.user.id,
        name: name.trim(),
        login: cleanLogin,
        role,
        department: (role === "staff" || MASTER_ROLES.includes(role)) ? department : null,
        branch_ids: branchIds || [],
      });
      if (profErr) {
        // откат auth-пользователя, чтобы не оставить «висяк»
        await svc.auth.admin.deleteUser(created.user.id);
        return json({ error: profErr.message }, 400);
      }
      return json({ userId: created.user.id, password });
    }

    // Для reset/delete нужен target-профиль + проверка прав над ним
    const targetId = (payload as { userId?: string }).userId;
    if (!targetId) return json({ error: "Не указан сотрудник" }, 400);
    if (targetId === caller.id) return json({ error: "Нельзя управлять собственным аккаунтом здесь" }, 400);

    const { data: target } = await svc
      .from("profiles").select("*").eq("id", targetId).single();
    if (!target) return json({ error: "Сотрудник не найден" }, 404);

    if (!isAdmin) {
      const ok = target.role === "staff" &&
        target.department === caller.department &&
        branchOverlap(target.branch_ids, caller.branch_ids);
      if (!ok) return json({ error: "Недостаточно прав для этого сотрудника" }, 403);
    }

    // ============ RESET PASSWORD ============
    if (action === "reset_password") {
      const password = genPassword();
      const { error: err } = await svc.auth.admin.updateUserById(targetId, { password });
      if (err) return json({ error: err.message }, 400);
      return json({ password });
    }

    // ============ DELETE ============
    if (action === "delete") {
      const { error: err } = await svc.auth.admin.deleteUser(targetId);
      if (err) return json({ error: err.message }, 400);
      // профиль удалится каскадом (FK on delete cascade)
      return json({ ok: true });
    }

    return json({ error: "Неизвестное действие" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
