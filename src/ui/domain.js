// Общие константы, дизайн-токены и чистые хелперы (перенесено из макета v11)
import { ChefHat, Wine, Users } from "lucide-react";

// ============ Design tokens ============
const C = {
  cream: "#f5f1e8", paper: "#faf7f0", ink: "#1c1915", inkSoft: "#4a4238",
  rule: "#d9cfbb", ruleSoft: "#ebe3d2",
  brick: "#b84a2e", brickDeep: "#8a3520",
  sage: "#5a7a4a", sageDeep: "#3d5530",
  amber: "#c68a2e", amberDeep: "#8a5f1e",
  slate: "#2d3748", gold: "#8a6a1e",
};
const fontImport = `@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500&family=Manrope:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');`;

// ============ Domain ============
const DEFAULT_COMPANY = "Supply Desk";
// backupSupplierId — резервный поставщик: закупщик может передать ему позицию,
// если основной не может привезти
// Категории — древо (до 2 уровней: корень → подкатегория)

// ===== Category tree helpers =====
const catById = (categories, id) => categories.find((c) => c.id === id);
const catNameOf = (categories, id) => catById(categories, id)?.name || "Прочее";
const catPathOf = (categories, id) => {
  const c = catById(categories, id); if (!c) return "Прочее";
  const p = c.parentId ? catById(categories, c.parentId) : null;
  return p ? `${p.name} › ${c.name}` : c.name;
};
const childrenOf = (categories, id) => categories.filter((c) => c.parentId === id);
const rootCats = (categories) => categories.filter((c) => !c.parentId);
const subtreeIds = (categories, id) =>
  [id, ...childrenOf(categories, id).flatMap((ch) => subtreeIds(categories, ch.id))];
// Плоский список для <select>: корни, под ними — дети с отступом
const flatCatOptions = (categories) => {
  const out = [];
  rootCats(categories).forEach((r) => {
    out.push({ id: r.id, label: r.name, depth: 0 });
    childrenOf(categories, r.id).forEach((ch) => out.push({ id: ch.id, label: ch.name, depth: 1 }));
  });
  return out;
};
// Кол-во товаров в категории с учётом подкатегорий
const subtreeProductCounts = (categories, catalogList) => {
  const map = new Map();
  categories.forEach((c) => {
    const ids = subtreeIds(categories, c.id);
    map.set(c.id, catalogList.filter((p) => ids.includes(p.categoryId)).length);
  });
  return map;
};

// Users
const ROLE_LABELS = {
  admin: "Администратор", chef: "Шеф-повар", head_barista: "Ст. бариста",
  hall_admin: "Админ зала", staff: "Сотрудник", buyer: "Закупщик",
};
const DEPT_META = {
  kitchen: { label: "Кухня", icon: ChefHat, color: C.brick },
  bar: { label: "Бар", icon: Wine, color: C.slate },
  hall: { label: "Зал", icon: Users, color: C.sage },
};

// ============ Per-LINE statuses (item.lineStatus) ============
// "pending"  — ждёт отправки поставщику
// "ordered"  — отправлена поставщику (часть конкретного PO)
// "received" — пришло и принято
// "partial"  — пришло частично (с пометкой)
// "missing"  — не пришло
// "cancelled"— отменена

// Aggregate request status from item statuses
function deriveRequestStatus(req) {
  if (req.status === "draft") return "draft";
  if (req.status === "cancelled") return "cancelled";
  if (req.status === "deleted") return "deleted";
  const items = req.items.filter((i) => i.lineStatus !== "cancelled");
  if (items.length === 0) return "cancelled";
  const allReceived = items.every((i) => ["received", "partial", "missing", "returned"].includes(i.lineStatus));
  if (allReceived) return "closed";
  const anyOrdered = items.some((i) => i.lineStatus === "ordered");
  const anyReceiving = items.some((i) => ["received", "partial", "missing", "returned"].includes(i.lineStatus));
  if (anyReceiving) return "receiving";
  if (anyOrdered) {
    const allOrdered = items.every((i) => i.lineStatus === "ordered");
    return allOrdered ? "ordered" : "partial";
  }
  return "new";
}

const statusMeta = {
  draft: { label: "Черновик", color: C.inkSoft, bg: C.ruleSoft },
  deleted: { label: "Удалена", color: "#8a8278", bg: "#ebe3d2" },
  new: { label: "Новая", color: C.brick, bg: "#fbe8df" },
  partial: { label: "Частично заказана", color: C.amberDeep, bg: "#fbefd3" },
  ordered: { label: "В заказе", color: C.amberDeep, bg: "#fbefd3" },
  receiving: { label: "На приёмке", color: C.slate, bg: "#e2e8f0" },
  closed: { label: "Закрыта", color: C.sageDeep, bg: "#e0ebd8" },
  cancelled: { label: "Отменена", color: "#8a8278", bg: "#ebe3d2" },
};

const lineStatusMeta = {
  pending: { label: "Ждёт", color: C.brick, bg: "#fbe8df" },
  ordered: { label: "Заказано", color: C.amberDeep, bg: "#fbefd3" },
  received: { label: "Принято", color: C.sageDeep, bg: "#e0ebd8" },
  partial: { label: "Частично", color: C.amberDeep, bg: "#fbefd3" },
  missing: { label: "Нет", color: C.brickDeep, bg: "#fbe8df" },
  returned: { label: "Возврат", color: C.slate, bg: "#e2e8f0" },
  cancelled: { label: "Отменена", color: "#8a8278", bg: "#ebe3d2" },
};

// Permissions
function canSee(user, req) {
  if (user.role === "admin" || user.role === "buyer") return true;
  if (user.department !== req.fromRole) return false;
  return user.branchIds.includes(req.branchId);
}
function canChangeDepartment(user) { return user.role === "admin" || user.role === "buyer"; }
function canChangeBranch(user) { return user.branchIds.length > 1 || user.role === "admin" || user.role === "buyer"; }
function defaultDepartmentFor(user) { return user.department || "kitchen"; }
function isBuyerView(user) { return user.role === "buyer" || user.role === "admin"; }

// ===== Team management permissions =====
// Top admin can manage everyone, including other admins/master roles, and branches.
// Master roles (chef, head_barista, hall_admin) can only create/edit 'staff' under their dept,
// and only on their own branches.
function canManageTeam(user) {
  return ["admin", "chef", "head_barista", "hall_admin"].includes(user.role);
}
function isMasterRole(role) {
  return ["chef", "head_barista", "hall_admin"].includes(role);
}
function isTopAdmin(user) { return user.role === "admin"; }

// Which user roles can {actor} create/manage?
function manageableRolesFor(actor) {
  if (actor.role === "admin") {
    // top admin can manage every role except other admins (you can't demote yourself)
    return ["admin", "chef", "head_barista", "hall_admin", "buyer", "staff"];
  }
  if (isMasterRole(actor.role)) {
    return ["staff"];
  }
  return [];
}

// Can {actor} manage {target}? (delete, edit, reset password)
function canManageUser(actor, target) {
  if (actor.id === target.id) return false; // can't manage self via team page
  if (actor.role === "admin") return true;
  if (isMasterRole(actor.role)) {
    if (target.role !== "staff") return false;
    if (target.department !== actor.department) return false;
    // must share at least one branch
    return target.branchIds.some((b) => actor.branchIds.includes(b));
  }
  return false;
}
// List of users {actor} sees on the team page
function visibleTeamFor(actor, allUsers) {
  if (actor.role === "admin") return allUsers;
  if (isMasterRole(actor.role)) {
    return allUsers.filter((u) =>
      // self
      u.id === actor.id ||
      // staff in same dept on overlapping branches
      (u.role === "staff" && u.department === actor.department &&
        u.branchIds.some((b) => actor.branchIds.includes(b)))
    );
  }
  return [actor];
}

// Robust copy-to-clipboard with fallback for iframe/sandboxed contexts
function copyToClipboard(text) {
  // Try modern Clipboard API first
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}
function fallbackCopy(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    ta.setAttribute("readonly", "");
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

// Date helpers
const nowISO = () => new Date().toISOString();
const daysFromNow = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString(); };
const fmtDate = (iso) => {
  const d = new Date(iso);
  const today = new Date(); today.setHours(0,0,0,0);
  const dd = new Date(iso); dd.setHours(0,0,0,0);
  const diff = Math.round((dd - today) / 86400000);
  const str = d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
  if (diff === 0) return `сегодня, ${str}`;
  if (diff === 1) return `завтра, ${str}`;
  if (diff === -1) return `вчера, ${str}`;
  if (diff > 0 && diff <= 7) return `через ${diff} дн., ${str}`;
  return str;
};
const dateKey = (iso) => new Date(iso).toISOString().slice(0, 10);
// Local date as YYYY-MM-DD (для <input type="date">, без сдвига UTC)
const localDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysFromToday = (iso) => {
  const today = new Date(); today.setHours(0,0,0,0);
  const dd = new Date(iso); dd.setHours(0,0,0,0);
  return Math.round((dd - today) / 86400000);
};



export {
  C, fontImport, DEFAULT_COMPANY,
  ROLE_LABELS, DEPT_META, statusMeta, lineStatusMeta, deriveRequestStatus,
  canSee, canChangeDepartment, canChangeBranch, defaultDepartmentFor, isBuyerView,
  canManageTeam, isMasterRole, isTopAdmin, manageableRolesFor, canManageUser, visibleTeamFor,
  copyToClipboard,
  nowISO, daysFromNow, fmtDate, dateKey, localDateStr, daysFromToday,
  catById, catNameOf, catPathOf, childrenOf, rootCats, subtreeIds,
  flatCatOptions, subtreeProductCounts,
};
