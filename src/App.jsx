import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader } from "lucide-react";
import { supabase, loginToEmail } from "./lib/supabaseClient.js";
import { useAppData } from "./lib/useAppData.js";
import {
  C, fontImport, deriveRequestStatus, dateKey, nowISO,
  canManageTeam, isBuyerView, catPathOf,
} from "./ui/domain.js";
import {
  TopBar, ProductionView, BuyerView, CatalogView, TeamView, VenueView,
  ProfileView, RequestModal,
} from "./ui/components.jsx";
import LoginPage from "./ui/LoginPage.jsx";

const mapProductRow = (r) => ({
  id: r.id, name: r.name, unit: r.unit, categoryId: r.category_id,
  supplierId: r.supplier_id, backupSupplierId: r.backup_supplier_id,
});

export default function App() {
  // ===== Auth session =====
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session); setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) =>
    setSession((prev) => (prev?.user?.id === s?.user?.id ? prev : s)));
    return () => sub.subscription.unsubscribe();
  }, []);

  const {
    branches, categories, suppliers, catalog, users, requests, pos,
    companyName, loading, error, refetch,
  } = useAppData(session);

  // Смещение серверного времени относительно часов устройства —
  // чтобы «сегодня» нельзя было подделать переводом локальной даты
  const [timeOffset, setTimeOffset] = useState(0);
  useEffect(() => {
    if (!session) return;
    supabase.rpc("server_now").then(({ data }) => {
      if (data) setTimeOffset(new Date(data).getTime() - Date.now());
    });
  }, [session]);
  const serverToday = () =>
    new Date(Date.now() + timeOffset).toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" });

  const currentUser = useMemo(
    () => (session ? users.find((u) => u.id === session.user.id) || null : null),
    [session, users]);

  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [view, setView] = useState("work");

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  const flash = (msg) => setToast(msg);

  const fail = (e, fallback = "Что-то пошло не так") => {
    // eslint-disable-next-line no-console
    console.error(e);
    flash(e?.message ? `Ошибка: ${e.message}` : fallback);
    return null;
  };

  // ===== Auth actions =====
  const attemptLogin = async (login, password) => {
    const { error: err } = await supabase.auth.signInWithPassword({
      email: loginToEmail(login), password,
    });
    if (err) {
      const reason = /credentials/i.test(err.message)
        ? "Неверный логин или пароль" : err.message;
      return { ok: false, reason };
    }
    return { ok: true };
  };
  const logout = async () => {
    await supabase.auth.signOut();
    setView("work");
  };
  const changeOwnPassword = async (oldPwd, newPwd) => {
    // Проверяем старый пароль повторным входом, затем меняем
    const { error: e1 } = await supabase.auth.signInWithPassword({
      email: loginToEmail(currentUser.login), password: oldPwd,
    });
    if (e1) { flash("Старый пароль введён неверно"); return false; }
    const { error: e2 } = await supabase.auth.updateUser({ password: newPwd });
    if (e2) return !!fail(e2);
    flash("Пароль изменён");
    return true;
  };

  // ===== Team (через Edge Function admin-users: auth-операции требуют service role) =====
  const invokeAdmin = async (body) => {
    const { data, error: err } = await supabase.functions.invoke("admin-users", { body });
    if (err) {
      // Тело ошибки функции достаём из контекста, если есть
      let msg = err.message;
      try {
        const ctx = await err.context?.json?.();
        if (ctx?.error) msg = ctx.error;
      } catch { /* ignore */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  };
  const addUser = async (payload) => {
    try {
      const data = await invokeAdmin({ action: "create", payload });
      await refetch();
      flash(`Сотрудник ${payload.name} создан`);
      return { user: { id: data.userId }, password: data.password };
    } catch (e) { return fail(e); }
  };
  const updateUser = async (id, patch) => {
    const { error: err } = await supabase.from("profiles").update({
      name: patch.name, role: patch.role,
      department: patch.department, branch_ids: patch.branchIds,
    }).eq("id", id);
    if (err) return fail(err);
    await refetch();
    flash("Данные сотрудника обновлены");
    return true;
  };
  const removeUser = async (id) => {
    try {
      await invokeAdmin({ action: "delete", payload: { userId: id } });
      await refetch();
      flash("Сотрудник удалён");
    } catch (e) { fail(e); }
  };
  const resetPassword = async (id) => {
    try {
      const data = await invokeAdmin({ action: "reset_password", payload: { userId: id } });
      flash("Пароль сброшен");
      return data.password;
    } catch (e) { return fail(e); }
  };

  // ===== Company / branches (admin) =====
  const updateCompanyName = async (name) => {
    if (!name.trim()) return;
    const { error: err } = await supabase.from("app_settings")
      .update({ company_name: name.trim() }).eq("id", 1);
    if (err) return fail(err);
    await refetch(); flash("Название компании обновлено");
  };
  const addBranch = async ({ name, address }) => {
    const { error: err } = await supabase.from("branches").insert({ name, address: address || "" });
    if (err) return fail(err);
    await refetch(); flash(`Филиал «${name}» создан`);
  };
  const updateBranch = async (id, { name, address }) => {
    if (!name?.trim()) return;
    const { error: err } = await supabase.from("branches")
      .update({ name: name.trim(), address: (address || "").trim() }).eq("id", id);
    if (err) return fail(err);
    await refetch(); flash(`Филиал «${name.trim()}» обновлён`);
  };
  const archiveBranch = async (id) => {
    const branch = branches.find((b) => b.id === id);
    if (!branch) return;
    const blocking = requests.filter((r) =>
      r.branchId === id && r.status === "active" &&
      deriveRequestStatus(r) !== "closed" && deriveRequestStatus(r) !== "cancelled");
    if (blocking.length > 0) { flash(`Нельзя архивировать: ${blocking.length} незакрытых заявок на филиале`); return; }
    const activeBranches = branches.filter((b) => !b.archivedAt && b.id !== id);
    if (activeBranches.length === 0) { flash("Нельзя архивировать единственный активный филиал"); return; }
    const { error: err } = await supabase.from("branches")
      .update({ archived_at: nowISO() }).eq("id", id);
    if (err) return fail(err);
    // Отвязываем филиал от сотрудников
    const affected = users.filter((u) => u.branchIds.includes(id));
    await Promise.all(affected.map((u) => supabase.from("profiles")
      .update({ branch_ids: u.branchIds.filter((bid) => bid !== id) }).eq("id", u.id)));
    await refetch(); flash(`Филиал «${branch.name}» отправлен в архив`);
  };
  const restoreBranch = async (id) => {
    const { error: err } = await supabase.from("branches").update({ archived_at: null }).eq("id", id);
    if (err) return fail(err);
    await refetch(); flash("Филиал восстановлен — привяжите к нему сотрудников вручную");
  };

  // ===== Categories =====
  const addCategory = async ({ name, parentId }) => {
    const nm = (name || "").trim();
    if (!nm) return null;
    const dup = categories.some((c) =>
      (c.parentId || null) === (parentId || null) && c.name.toLowerCase() === nm.toLowerCase());
    if (dup) { flash("Категория с таким названием уже есть на этом уровне"); return null; }
    const parent = parentId ? categories.find((c) => c.id === parentId) : null;
    if (parentId && !parent) return null;
    if (parent && parent.parentId) { flash("Вкладывать глубже двух уровней нельзя"); return null; }
    const { data, error: err } = await supabase.from("categories")
      .insert({ name: nm, parent_id: parentId || null }).select().single();
    if (err) return fail(err);
    await refetch();
    flash(parent ? `Подкатегория «${nm}» создана в «${parent.name}»` : `Категория «${nm}» создана`);
    return { id: data.id, name: data.name, parentId: data.parent_id };
  };
  const updateCategory = async (id, patch) => {
    const dbPatch = {};
    if (patch.name !== undefined) {
      const nm = patch.name.trim();
      if (!nm) return;
      const me = categories.find((c) => c.id === id);
      const targetParent = patch.parentId !== undefined ? (patch.parentId || null) : (me?.parentId || null);
      const dup = categories.some((c) => c.id !== id &&
        (c.parentId || null) === targetParent && c.name.toLowerCase() === nm.toLowerCase());
      if (dup) { flash("Категория с таким названием уже есть на этом уровне"); return; }
      dbPatch.name = nm;
    }
    if (patch.parentId !== undefined) {
      if (patch.parentId === id) return;
      const parent = patch.parentId ? categories.find((c) => c.id === patch.parentId) : null;
      if (parent && parent.parentId) { flash("Вкладывать глубже двух уровней нельзя"); return; }
      const hasKids = categories.some((c) => c.parentId === id);
      if (patch.parentId && hasKids) { flash("У категории есть подкатегории — сначала перенесите их"); return; }
      dbPatch.parent_id = patch.parentId || null;
    }
    const { error: err } = await supabase.from("categories").update(dbPatch).eq("id", id);
    if (err) return fail(err);
    await refetch(); flash("Категория обновлена");
  };
  const removeCategory = async (id) => {
    const kids = categories.filter((c) => c.parentId === id).length;
    if (kids > 0) { flash(`Нельзя удалить: внутри ${kids} подкатегорий — сначала удалите или перенесите их`); return; }
    const linked = catalog.filter((c) => c.categoryId === id).length;
    if (linked > 0) { flash(`Нельзя удалить: ${linked} товаров в категории — сначала перенесите их`); return; }
    const cat = categories.find((c) => c.id === id);
    const { error: err } = await supabase.from("categories").delete().eq("id", id);
    if (err) return fail(err);
    await refetch(); flash(`Категория «${cat?.name}» удалена`);
  };

  // ===== Catalog =====
  const OPEN_LINE = (ls) => !["received", "partial", "missing", "returned", "cancelled"].includes(ls);
  const addCatalogItem = async (item) => {
    const { data, error: err } = await supabase.from("products").insert({
      name: item.name, unit: item.unit, category_id: item.categoryId,
      supplier_id: item.supplierId, backup_supplier_id: item.backupSupplierId || null,
    }).select().single();
    if (err) return fail(err);
    await refetch();
    return mapProductRow(data);
  };
  const updateCatalogItem = async (id, patch) => {
    const dbPatch = {};
    if (patch.name !== undefined) dbPatch.name = patch.name;
    if (patch.unit !== undefined) dbPatch.unit = patch.unit;
    if (patch.categoryId !== undefined) dbPatch.category_id = patch.categoryId;
    if (patch.supplierId !== undefined) dbPatch.supplier_id = patch.supplierId;
    if (patch.backupSupplierId !== undefined) dbPatch.backup_supplier_id = patch.backupSupplierId;
    const { error: err } = await supabase.from("products").update(dbPatch).eq("id", id);
    if (err) return fail(err);
    await refetch(); flash("Позиция каталога обновлена");
  };
  const removeCatalogItem = async (id) => {
    const inUse = requests.some((r) => r.status === "active" &&
      r.items.some((it) => it.catId === id && OPEN_LINE(it.lineStatus)));
    if (inUse) { flash("Нельзя удалить: позиция есть в открытых заявках"); return; }
    const item = catalog.find((x) => x.id === id);
    const { error: err } = await supabase.from("products").delete().eq("id", id);
    if (err) return fail(err);
    await refetch(); flash(`«${item?.name}» удалена из каталога`);
  };

  // ===== Bulk catalog operations =====
  const bulkAssignPrimary = async (ids, supplierId) => {
    if (!ids.length || !supplierId) return;
    const affected = catalog.filter((p) => ids.includes(p.id));
    const cleared = affected.filter((p) => p.backupSupplierId === supplierId).length;
    const { error: e1 } = await supabase.from("products")
      .update({ supplier_id: supplierId }).in("id", ids);
    if (e1) return fail(e1);
    if (cleared > 0) {
      await supabase.from("products").update({ backup_supplier_id: null })
        .in("id", ids).eq("backup_supplier_id", supplierId);
    }
    await refetch();
    const supName = suppliers.find((s) => s.id === supplierId)?.name || "?";
    flash(`Основной «${supName}» назначен для ${ids.length} товаров` +
      (cleared ? ` · у ${cleared} снят совпадающий резерв` : ""));
  };
  const bulkAssignBackup = async (ids, supplierId) => {
    if (!ids.length) return;
    if (!supplierId) {
      const { error: err } = await supabase.from("products")
        .update({ backup_supplier_id: null }).in("id", ids);
      if (err) return fail(err);
      await refetch(); flash(`Резервный поставщик снят у ${ids.length} товаров`);
      return;
    }
    const affected = catalog.filter((p) => ids.includes(p.id));
    const okIds = affected.filter((p) => p.supplierId !== supplierId).map((p) => p.id);
    const skipped = affected.length - okIds.length;
    if (okIds.length === 0) { flash("Не назначено: у всех выбранных этот поставщик уже основной"); return; }
    const { error: err } = await supabase.from("products")
      .update({ backup_supplier_id: supplierId }).in("id", okIds);
    if (err) return fail(err);
    await refetch();
    const supName = suppliers.find((s) => s.id === supplierId)?.name || "?";
    flash(`Резерв «${supName}» назначен: ${okIds.length}` +
      (skipped ? ` · пропущено ${skipped} (совпадает с основным)` : ""));
  };
  const bulkAssignCategory = async (ids, categoryId) => {
    if (!ids.length || !categoryId) return;
    const { error: err } = await supabase.from("products")
      .update({ category_id: categoryId }).in("id", ids);
    if (err) return fail(err);
    await refetch();
    flash(`${ids.length} товаров → категория «${catPathOf(categories, categoryId)}»`);
  };

  // ===== Suppliers =====
  const addSupplier = async (payload) => {
    const { error: err } = await supabase.from("suppliers").insert({
      name: payload.name, scope: payload.scope, channel: payload.channel, contact: payload.contact,
    });
    if (err) return fail(err);
    await refetch(); flash(`Поставщик «${payload.name}» добавлен`);
  };
  const updateSupplier = async (id, patch) => {
    const { error: err } = await supabase.from("suppliers").update({
      name: patch.name, scope: patch.scope, channel: patch.channel, contact: patch.contact,
    }).eq("id", id);
    if (err) return fail(err);
    await refetch(); flash("Данные поставщика обновлены");
  };
  const removeSupplier = async (id) => {
    const linked = catalog.filter((c) => c.supplierId === id).length;
    if (linked > 0) { flash(`Нельзя удалить: ${linked} товаров привязано как к основному — сначала перепривяжите их`); return; }
    const hasOpenLines = requests.some((r) => r.status === "active" &&
      r.items.some((it) => it.supplierId === id && OPEN_LINE(it.lineStatus)));
    if (hasOpenLines) { flash("Нельзя удалить: у поставщика есть незакрытые позиции в заявках"); return; }
    const sup = suppliers.find((s) => s.id === id);
    // Снимаем его как резервного, где был указан
    await supabase.from("products").update({ backup_supplier_id: null }).eq("backup_supplier_id", id);
    const { error: err } = await supabase.from("suppliers").delete().eq("id", id);
    if (err) return fail(err);
    await refetch(); flash(`Поставщик «${sup?.name}» удалён`);
  };

  // ===== Requests =====
  // Открытая заявка на тот же филиал+отдел+дату, которую закупщик ещё не начал заказывать
  const findMergeTarget = (branchId, dept, neededByISO, excludeId) => {
    const key = dateKey(neededByISO);
    return requests.find((r) =>
      r.id !== excludeId && r.status === "active" &&
      r.branchId === branchId && r.fromRole === dept &&
      dateKey(r.neededBy) === key &&
      r.items.every((it) => it.lineStatus === "pending" || it.lineStatus === "cancelled")
    ) || null;
  };

  const insertItems = (requestId, items) =>
    supabase.from("request_items").insert(items.map((it) => ({
      request_id: requestId, product_id: it.catId, name: it.name, unit: it.unit,
      qty: Number(it.qty) || 0, supplier_id: it.supplierId, line_status: "pending",
    })));

  const saveRequest = async (payload, targetIsActive) => {
    const existing = payload.id && requests.find((r) => r.id === payload.id);

    // При отправке: если открытая заявка на эту дату+филиал+отдел уже есть —
    // доливаем позиции в неё (совпадающие pending-строки суммируются), дубль не создаём.
    const isSending = targetIsActive === true && (!existing || existing.status === "draft");
    if (isSending) {
      const target = findMergeTarget(payload.branchId, payload.fromRole, payload.neededBy, payload.id);
      if (target) {
        try {
          for (const ni of payload.items) {
            const match = target.items.find((o) =>
              o.catId === ni.catId && o.unit === ni.unit && o.lineStatus === "pending");
            if (match) {
              const { error: err } = await supabase.from("request_items")
                .update({ qty: (Number(match.qty) || 0) + (Number(ni.qty) || 0) })
                .eq("id", match.id);
              if (err) throw err;
            } else {
              const { error: err } = await insertItems(target.id, [ni]);
              if (err) throw err;
            }
          }
          const { error: err2 } = await supabase.from("requests").update({
            notes: [target.notes, payload.notes].filter(Boolean).join(" · "),
            urgency: (target.urgency === "urgent" || payload.urgency === "urgent") ? "urgent" : "normal",
          }).eq("id", target.id);
          if (err2) throw err2;
          if (existing && existing.status === "draft") {
            await supabase.from("requests").delete().eq("id", existing.id);
          }
          await refetch();
          flash(`Позиции добавлены в заявку ${target.code} — она уже открыта на эту дату и филиал`);
          setModal(null);
          return;
        } catch (e) { fail(e); return; }
      }
    }

    try {
      if (existing) {
        const reqPatch = {
          branch_id: payload.branchId, from_role: payload.fromRole,
          needed_by: payload.neededBy, urgency: payload.urgency, notes: payload.notes,
        };
        if (targetIsActive !== undefined) reqPatch.status = targetIsActive ? "active" : "draft";
        const { error: e1 } = await supabase.from("requests").update(reqPatch).eq("id", existing.id);
        if (e1) throw e1;
        // Диф по строкам: pending можно менять/удалять, заказанные не трогаем
        const newByKey = new Map(payload.items.map((it) => [`${it.catId}|${it.unit}`, it]));
        for (const old of existing.items) {
          const ni = newByKey.get(`${old.catId}|${old.unit}`);
          if (ni) {
            newByKey.delete(`${old.catId}|${old.unit}`);
            if (old.lineStatus === "pending" &&
                (Number(ni.qty) !== old.qty || ni.supplierId !== old.supplierId)) {
              const { error: err } = await supabase.from("request_items")
                .update({ qty: Number(ni.qty) || 0, supplier_id: ni.supplierId }).eq("id", old.id);
              if (err) throw err;
            }
          } else if (old.lineStatus === "pending") {
            const { error: err } = await supabase.from("request_items").delete().eq("id", old.id);
            if (err) throw err;
          }
        }
        const toInsert = [...newByKey.values()];
        if (toInsert.length) {
          const { error: err } = await insertItems(existing.id, toInsert);
          if (err) throw err;
        }
        await refetch();
        flash(targetIsActive ? `Черновик ${existing.code} отправлен закупщику` : `${existing.code} сохранена`);
      } else {
        const { data, error: e1 } = await supabase.from("requests").insert({
          branch_id: payload.branchId, from_role: payload.fromRole,
          from_user: payload.fromUserId, from_name: payload.fromName,
          needed_by: payload.neededBy, urgency: payload.urgency,
          notes: payload.notes, status: targetIsActive ? "active" : "draft",
        }).select().single();
        if (e1) throw e1;
        if (payload.items.length) {
          const { error: e2 } = await insertItems(data.id, payload.items);
          if (e2) throw e2;
        }
        await refetch();
        flash(targetIsActive ? `Заявка №${data.code_num} отправлена закупщику` : `Черновик №${data.code_num} сохранён`);
      }
      setModal(null);
    } catch (e) { fail(e); }
  };

  const updateRequest = async (id, patch) => {
    const dbPatch = {};
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.notes !== undefined) dbPatch.notes = patch.notes;
    if (patch.urgency !== undefined) dbPatch.urgency = patch.urgency;
    const { error: err } = await supabase.from("requests").update(dbPatch).eq("id", id);
    if (err) return fail(err);
    await refetch();
  };

  const updateItemQty = async (reqId, catId, unit, newQty) => {
    const { error: err } = await supabase.from("request_items")
      .update({ qty: Number(newQty) || 0 })
      .eq("request_id", reqId).eq("product_id", catId).eq("unit", unit);
    if (err) return fail(err);
    await refetch(); flash("Количество обновлено");
  };

  const switchLineSupplier = async (reqId, catId, unit, newSupplierId) => {
    const { error: err } = await supabase.from("request_items")
      .update({ supplier_id: newSupplierId })
      .eq("request_id", reqId).eq("product_id", catId).eq("unit", unit)
      .eq("line_status", "pending");
    if (err) return fail(err);
    await refetch();
    const supName = suppliers.find((s) => s.id === newSupplierId)?.name || "—";
    flash(`Позиция передана поставщику «${supName}»`);
  };

  const createPurchaseOrder = async (supplierId, branchIds, lineKeys) => {
    try {
      const { data: po, error: e1 } = await supabase.from("purchase_orders").insert({
        supplier_id: supplierId, created_by: currentUser.id, branch_ids: branchIds,
      }).select().single();
      if (e1) throw e1;
      // Ключи строк → id строк из состояния
      const itemIds = lineKeys.map((k) => {
        const r = requests.find((rr) => rr.id === k.reqId);
        const it = r?.items.find((i) => i.catId === k.catId && i.unit === k.unit);
        return it?.id;
      }).filter(Boolean);
      const { error: e2 } = await supabase.from("request_items")
        .update({ line_status: "ordered", po_id: po.id }).in("id", itemIds);
      if (e2) throw e2;
      await refetch();
      flash(`Заказ поставщику отправлен — ${lineKeys.length} позиций`);
    } catch (e) { fail(e); }
  };

  const markPOArrived = async (poId) => {
    const { error: err } = await supabase.from("request_items")
      .update({ line_status: "arrived" }).eq("po_id", poId).eq("line_status", "ordered");
    if (err) return fail(err);
    await refetch(); flash("Уведомление о приходе отправлено на стороны для приёмки");
  };

  const receiveLines = async (reqId, lineUpdates, note) => {
    try {
      const r = requests.find((rr) => rr.id === reqId);
      for (const u of lineUpdates) {
        const it = r?.items.find((i) => i.catId === u.catId && i.unit === u.unit);
        if (!it) continue;
        // Фиксируем фактически принятое: полностью → заявленное,
        // частично → введённое число, нет/возврат → 0
        const qtyReceived =
          u.status === "received" ? Number(it.qty) || 0 :
          u.status === "partial" ? Number(u.qtyReceived) || 0 : 0;
        const { error: err } = await supabase.from("request_items")
          .update({ line_status: u.status, qty_received: qtyReceived }).eq("id", it.id);
        if (err) throw err;
      }
      if (note) {
        await supabase.from("requests").update({ receiving_note: note }).eq("id", reqId);
      }
      await refetch(); flash("Приёмка зафиксирована");
    } catch (e) { fail(e); }
  };

  // Закупщик/админ удаляет заявку — мягкое удаление, остаётся в архиве с пометкой
  const deleteRequestByBuyer = async (id) => {
    const req = requests.find((r) => r.id === id);
    if (!req) return;
    const untouchable = req.items.some((it) => !["pending", "cancelled"].includes(it.lineStatus));
    if (untouchable) {
      flash("Нельзя удалить: по заявке уже есть заказанные или принятые позиции");
      return;
    }
    const { error: err } = await supabase.from("requests").update({ status: "deleted" }).eq("id", id);
    if (err) return fail(err);
    await refetch();
    setModal(null);
    flash(`Заявка ${req.code} удалена — запись осталась в архиве с пометкой «Удалена»`);
  };

  const deleteDraft = async (id) => {
    const { error: err } = await supabase.from("requests").delete().eq("id", id);
    if (err) return fail(err);
    await refetch(); flash("Черновик удалён");
  };

  // ===== Render =====
  const shell = (children) => (
    <div className="min-h-screen w-full" style={{
      background: C.cream, color: C.ink, fontFamily: "'Manrope', system-ui, sans-serif",
      backgroundImage: `radial-gradient(${C.ruleSoft} 1px, transparent 1px)`, backgroundSize: "22px 22px",
    }}>
      <style>{fontImport}</style>
      {children}
    </div>
  );

  if (!authReady) {
    return shell(
      <div className="min-h-screen flex items-center justify-center">
        <Loader className="animate-spin" style={{ color: C.inkSoft }} />
      </div>
    );
  }

  if (!session) {
    return shell(
      <LoginPage companyName={companyName} attemptLogin={attemptLogin} />
    );
  }

  if (loading) {
    return shell(
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader className="animate-spin" style={{ color: C.inkSoft }} />
        <div className="text-sm" style={{ color: C.inkSoft }}>Загружаем данные...</div>
      </div>
    );
  }

  if (!currentUser) {
    return shell(
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="text-lg" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
          Профиль не найден
        </div>
        <div className="text-sm max-w-md" style={{ color: C.inkSoft }}>
          Аккаунт есть в системе входа, но профиль сотрудника не создан.
          Обратитесь к администратору{error ? ` (ошибка: ${error})` : ""}.
        </div>
        <button onClick={logout} className="px-4 py-2 rounded-full text-sm font-semibold"
          style={{ background: C.ink, color: C.paper }}>
          Выйти
        </button>
      </div>
    );
  }

  return shell(
    <>
      <TopBar currentUser={currentUser} branches={branches} requests={requests}
        companyName={companyName} view={view} setView={setView} onLogout={logout} />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24">
        {view === "team" && canManageTeam(currentUser) ? (
          <TeamView currentUser={currentUser} users={users} branches={branches}
            addUser={addUser} updateUser={updateUser} removeUser={removeUser} resetPassword={resetPassword}
            companyName={companyName}
            requests={requests} flash={flash} />
        ) : view === "venue" && currentUser.role === "admin" ? (
          <VenueView currentUser={currentUser} branches={branches} requests={requests}
            companyName={companyName} updateCompanyName={updateCompanyName}
            addBranch={addBranch} updateBranch={updateBranch}
            archiveBranch={archiveBranch} restoreBranch={restoreBranch}
            users={users} flash={flash} />
        ) : view === "profile" ? (
          <ProfileView currentUser={currentUser} branches={branches}
            changeOwnPassword={changeOwnPassword} />
        ) : view === "catalog" && isBuyerView(currentUser) ? (
          <CatalogView catalog={catalog} suppliers={suppliers} requests={requests}
            categories={categories}
            addCatalogItem={addCatalogItem} updateCatalogItem={updateCatalogItem}
            removeCatalogItem={removeCatalogItem}
            addCategory={addCategory} updateCategory={updateCategory} removeCategory={removeCategory}
            bulkAssignPrimary={bulkAssignPrimary} bulkAssignBackup={bulkAssignBackup}
            bulkAssignCategory={bulkAssignCategory}
            addSupplier={addSupplier} updateSupplier={updateSupplier} removeSupplier={removeSupplier}
            flash={flash} />
        ) : isBuyerView(currentUser) ? (
          <BuyerView currentUser={currentUser} requests={requests} pos={pos} suppliers={suppliers}
            branches={branches} catalog={catalog} categories={categories} companyName={companyName}
            updateRequest={updateRequest} updateItemQty={updateItemQty}
            createPurchaseOrder={createPurchaseOrder} markPOArrived={markPOArrived}
            switchLineSupplier={switchLineSupplier}
            flash={flash}
            openCreate={() => setModal({ mode: "create" })}
            openEdit={(req) => setModal({ mode: "edit", request: req })} />
        ) : (
          <ProductionView currentUser={currentUser} users={users} branches={branches}
            requests={requests} suppliers={suppliers}
            updateRequest={updateRequest} deleteDraft={deleteDraft} receiveLines={receiveLines}
            flash={flash}
            openCreate={() => setModal({ mode: "create" })}
            openEdit={(req) => setModal({ mode: "edit", request: req })} />
        )}
      </main>
      {modal && (
        <RequestModal mode={modal.mode} request={modal.request} currentUser={currentUser}
          branches={branches} catalog={catalog} suppliers={suppliers} categories={categories}
          mergeTargetFor={findMergeTarget} serverToday={serverToday()}
          onDeleteRequest={isBuyerView(currentUser) ? deleteRequestByBuyer : null}
          onClose={() => setModal(null)} onAddCatalog={addCatalogItem}
          onSaveDraft={(p) => saveRequest(p, false)} onSend={(p) => saveRequest(p, true)}
          onSaveEdit={(p) => saveRequest(p)} />
      )}
      {toast && (
        <div className="fixed bottom-6 left-1/2 px-5 py-3 rounded-full shadow-lg text-sm font-medium flex items-center gap-2"
          style={{ background: C.ink, color: C.paper, transform: "translateX(-50%)", zIndex: 60 }}>
          <CheckCircle2 size={16} style={{ color: "#9dc587" }} />{toast}
        </div>
      )}
    </>
  );
}
