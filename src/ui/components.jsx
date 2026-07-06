// Все view-компоненты интерфейса (перенесены из макета v11, адаптированы под Supabase)
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  ChefHat, Wine, Users, ShoppingCart, Plus, Search, Clock, AlertCircle,
  CheckCircle2, XCircle, Package, Send, FileText, MessageCircle, ChevronRight,
  Truck, Trash2, Calendar, X, Check, AlertTriangle, FileEdit, MapPin, Pencil,
  Shield, Crown, ChevronDown, Tag, Loader, ArrowLeftRight, Link2, LifeBuoy,
  FolderTree, CornerDownRight, CheckSquare, Square,
} from "lucide-react";
import {
  C, ROLE_LABELS, DEPT_META, statusMeta, lineStatusMeta, deriveRequestStatus,
  canSee, canChangeDepartment, canChangeBranch, defaultDepartmentFor, isBuyerView,
  canManageTeam, isMasterRole, isTopAdmin, manageableRolesFor, canManageUser, visibleTeamFor,
  copyToClipboard, fmtDate, dateKey, localDateStr, daysFromToday,
  catById, catNameOf, catPathOf, childrenOf, rootCats, subtreeIds,
  flatCatOptions, subtreeProductCounts,
} from "./domain.js";

// ============ TopBar with user switcher ============
function TopBar({ currentUser, branches, requests, view, setView,
  companyName, onLogout }) {

  const newCount = requests.filter((r) => r.status === "active" &&
    r.items.some((i) => i.lineStatus === "pending")).length;

  const branchLabel = (u) => {
    if (u.branchIds.length === branches.length) return "все филиалы";
    return "филиал " + u.branchIds.map((id) => branches.find((b) => b.id === id)?.name).join(", ");
  };
  const userIcon = (u) => {
    if (u.role === "admin") return Crown;
    if (u.role === "buyer") return ShoppingCart;
    if (u.department) return DEPT_META[u.department].icon;
    return Shield;
  };
  const userColor = (u) => {
    if (u.role === "admin") return C.gold;
    if (u.role === "buyer") return C.amberDeep;
    if (u.department) return DEPT_META[u.department].color;
    return C.ink;
  };

  const CurIcon = userIcon(currentUser);

  return (
    <header className="w-full border-b relative" style={{ borderColor: C.rule, background: C.paper }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col gap-3">
        <div className="flex items-end justify-between flex-wrap gap-3">
          <div className="select-none">
            <div className="text-xs uppercase"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.25em" }}>
              Supply Desk · {companyName}
            </div>
            <h1 className="text-2xl sm:text-3xl leading-none mt-1"
              style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, letterSpacing: "-0.02em" }}>
              Кухня · Бар · Зал{" "}
              <span style={{ color: C.brick, fontStyle: "italic", fontWeight: 500 }}>→ Закупщик</span>
            </h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!isBuyerView(currentUser) && newCount > 0 && (
              <div className="text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5"
                style={{ background: C.brick, color: "#fff" }}>
                <AlertCircle size={12} /> Закупщику {newCount} новых заявок
              </div>
            )}
            <button onClick={onLogout}
              className="text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5"
              style={{ background: C.ruleSoft, color: C.ink }}>
              Выйти
            </button>
          </div>
        </div>
        {/* Current user pill */}
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl w-full sm:w-auto"
          style={{ background: C.paper, border: `1.5px solid ${C.rule}` }}>
          <div className="p-2 rounded-full flex-none" style={{ background: userColor(currentUser), color: "#fff" }}>
            <CurIcon size={16} />
          </div>
          <div className="text-left min-w-0">
            <div className="text-xs uppercase tracking-wider"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>Вход как</div>
            <div className="text-sm font-semibold truncate" style={{ fontFamily: "'Fraunces', serif" }}>
              {currentUser.name} · {ROLE_LABELS[currentUser.role]}
              {currentUser.department && ` (${DEPT_META[currentUser.department].label})`}
              <span style={{ color: C.inkSoft, fontWeight: 400 }}> · {branchLabel(currentUser)}</span>
            </div>
          </div>
        </div>

        {/* View navigation */}
        <div className="flex items-center gap-2 flex-wrap">
          <ViewTab label="Заявки" active={view === "work"} onClick={() => setView("work")} />
          {isBuyerView(currentUser) && (
            <ViewTab label="Каталог" active={view === "catalog"} onClick={() => setView("catalog")} />
          )}
          {canManageTeam(currentUser) && (
            <ViewTab label="Сотрудники" active={view === "team"} onClick={() => setView("team")} />
          )}
          {currentUser.role === "admin" && (
            <ViewTab label="Заведение" active={view === "venue"} onClick={() => setView("venue")} />
          )}
          <ViewTab label="Мой профиль" active={view === "profile"} onClick={() => setView("profile")} />
        </div>
      </div>
    </header>
  );
}

function ViewTab({ label, active, onClick }) {
  return (
    <button onClick={onClick}
      className="px-3 py-1.5 rounded-full text-sm font-semibold transition-all"
      style={{ background: active ? C.ink : "transparent", color: active ? C.paper : C.inkSoft,
        border: `1px solid ${active ? C.ink : C.rule}` }}>
      {label}
    </button>
  );
}

// ============ Production view ============
function ProductionView({ currentUser, users, branches, requests, suppliers,
  updateRequest, deleteDraft, receiveLines, flash, openCreate, openEdit }) {

  const visible = requests.filter((r) => canSee(currentUser, r));
  const isDeptAdmin = ["chef", "head_barista", "hall_admin"].includes(currentUser.role);

  const [branchFilter, setBranchFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");

  const filtered = useMemo(() => visible.filter((r) => {
    if (branchFilter !== "all" && r.branchId !== branchFilter) return false;
    if (userFilter !== "all" && r.fromUserId !== userFilter) return false;
    return true;
  }), [visible, branchFilter, userFilter]);

  const drafts = filtered.filter((r) => r.status === "draft");
  // Has any line marked as 'arrived' awaiting receiving
  const toReceive = filtered.filter((r) => r.items.some((i) => i.lineStatus === "arrived"));
  const active = filtered.filter((r) => r.status === "active" &&
    deriveRequestStatus(r) !== "closed" && deriveRequestStatus(r) !== "cancelled");
  const archived = filtered.filter((r) =>
    ["closed", "cancelled", "deleted"].includes(deriveRequestStatus(r)));

  const dept = currentUser.department;
  const DeptIcon = DEPT_META[dept]?.icon || Shield;
  const deptColor = DEPT_META[dept]?.color || C.ink;

  const myTeam = useMemo(() => {
    if (!isDeptAdmin) return [];
    return users.filter((u) => u.department === dept && u.role === "staff" &&
      u.branchIds.some((b) => currentUser.branchIds.includes(b)));
  }, [isDeptAdmin, users, dept, currentUser]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            {isDeptAdmin ? "Управление отделом" : "Моя сторона"}
          </div>
          <h2 className="text-2xl flex items-center gap-2"
            style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
            <DeptIcon size={22} style={{ color: deptColor }} />
            {DEPT_META[dept].label}
            {currentUser.role === "staff" && (
              <span style={{ fontWeight: 400, color: C.inkSoft, fontSize: 18 }}>
                , филиал {branches.find((b) => b.id === currentUser.branchIds[0])?.name}
              </span>
            )}
          </h2>
        </div>
        {(() => {
          const myActiveBranches = currentUser.branchIds.filter((bid) =>
            branches.find((b) => b.id === bid && !b.archivedAt));
          if (myActiveBranches.length === 0) {
            return (
              <div className="text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5"
                style={{ background: "#fbe8df", color: C.brickDeep, maxWidth: 360 }}>
                <AlertCircle size={12} className="flex-none" />
                Все ваши филиалы в архиве — новые заявки временно недоступны
              </div>
            );
          }
          return (
            <button onClick={openCreate}
              className="px-4 py-2.5 rounded-full flex items-center gap-2 text-sm font-semibold shadow-sm"
              style={{ background: C.brick, color: "#fff" }}>
              <Plus size={16} /> Новая заявка
            </button>
          );
        })()}
      </div>

      {isDeptAdmin && (currentUser.branchIds.length > 1 || myTeam.length > 0) && (
        <div className="flex flex-col gap-2">
          {currentUser.branchIds.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>Филиал:</span>
              <ToggleChip label="Все" active={branchFilter === "all"} onClick={() => setBranchFilter("all")} />
              {currentUser.branchIds.map((bid) => (
                <ToggleChip key={bid} label={branches.find((b) => b.id === bid)?.name}
                  active={branchFilter === bid} onClick={() => setBranchFilter(bid)} />
              ))}
            </div>
          )}
          {myTeam.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>Команда:</span>
              <ToggleChip label="Все" active={userFilter === "all"} onClick={() => setUserFilter("all")} />
              <ToggleChip label={`${currentUser.name} (я)`} active={userFilter === currentUser.id}
                onClick={() => setUserFilter(currentUser.id)} />
              {myTeam.map((u) => (
                <ToggleChip key={u.id} label={u.name}
                  active={userFilter === u.id} onClick={() => setUserFilter(u.id)} />
              ))}
            </div>
          )}
        </div>
      )}

      {drafts.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm uppercase tracking-wider flex items-center gap-2"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            <FileEdit size={14} /> Черновики ({drafts.length}) — пока не отправлено
          </h3>
          {drafts.map((r) => (
            <DraftCard key={r.id} req={r} branches={branches}
              onEdit={() => openEdit(r)} onDelete={() => deleteDraft(r.id)}
              onSend={() => { updateRequest(r.id, { status: "active" }); flash(`${r.code} отправлена закупщику`); }} />
          ))}
        </section>
      )}

      {toReceive.length > 0 && (
        <section className="rounded-2xl p-5" style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-full" style={{ background: C.amber, color: "#fff" }}>
              <Truck size={18} />
            </div>
            <div className="flex-1">
              <div className="text-sm uppercase tracking-wider font-bold" style={{ color: C.amberDeep }}>
                Требуется приёмка
              </div>
              <p className="text-sm mt-1" style={{ color: C.inkSoft }}>
                Приехали только те позиции, что отмечены ниже. Проверьте и подтвердите.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3">
            {toReceive.map((r) => (
              <ReceivingCard key={r.id} req={r} branches={branches}
                onConfirm={(updates, note) => receiveLines(r.id, updates, note)} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h3 className="text-sm uppercase tracking-wider"
          style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
          Активные ({active.length})
        </h3>
        {active.length === 0 && drafts.length === 0 && toReceive.length === 0 && (
          <EmptyState text="По этому фильтру заявок нет. Нажмите «Новая заявка», чтобы добавить." />
        )}
        {active.map((r) => (
          <RequestCard key={r.id} req={r} suppliers={suppliers} branches={branches}
            canEdit={isDeptAdmin || r.fromUserId === currentUser.id} onEdit={() => openEdit(r)} />
        ))}
      </section>

      {archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            Архив ({archived.length})
          </h3>
          {archived.map((r) => (
            <RequestCard key={r.id} req={r} suppliers={suppliers} branches={branches} dimmed />
          ))}
        </section>
      )}
    </div>
  );
}

function ToggleChip({ label, active, onClick }) {
  return (
    <button onClick={onClick} className="px-3 py-1 rounded-full text-xs font-semibold"
      style={{ background: active ? C.ink : "transparent", color: active ? C.paper : C.ink,
        border: `1px solid ${active ? C.ink : C.rule}` }}>{label}</button>
  );
}


// ============ Универсальное окно подтверждения ============
function ConfirmDialog({ title, message, confirmLabel = "Удалить", danger = true, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center px-4"
      style={{ background: "rgba(26,22,18,0.55)", zIndex: 80 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="w-full max-w-sm rounded-2xl p-5 flex flex-col gap-3"
        style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
        <div className="flex items-center gap-2">
          <AlertTriangle size={18} style={{ color: danger ? C.brickDeep : C.amberDeep }} />
          <div className="text-base font-semibold" style={{ fontFamily: "'Fraunces', serif" }}>{title}</div>
        </div>
        <div className="text-sm" style={{ color: C.inkSoft }}>{message}</div>
        <div className="flex gap-2 mt-1">
          <button onClick={onCancel} className="flex-1 py-2 rounded-full text-sm font-semibold"
            style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
          <button onClick={onConfirm} className="flex-1 py-2 rounded-full text-sm font-semibold"
            style={{ background: danger ? C.brickDeep : C.ink, color: "#fff" }}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function DraftCard({ req, branches, onEdit, onDelete, onSend }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="rounded-2xl p-5" style={{ background: C.paper, border: `1px dashed ${C.inkSoft}` }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex-1" style={{ minWidth: 200 }}>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2 py-0.5 rounded-full font-bold flex items-center gap-1"
              style={{ background: statusMeta.draft.bg, color: statusMeta.draft.color,
                fontFamily: "'JetBrains Mono', monospace" }}>
              <FileEdit size={10} /> Черновик
            </span>
            <span className="text-sm font-bold" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{req.code}</span>
            <span className="text-xs" style={{ color: C.inkSoft }}>
              · {req.fromName} · {branches.find((b) => b.id === req.branchId)?.name}
            </span>
          </div>
          <div className="text-xs mt-2" style={{ color: C.inkSoft }}>
            {req.items.length} позиций · нужно к {fmtDate(req.neededBy)}
          </div>
          <div className="mt-2 text-sm">
            {req.items.slice(0, 3).map((i) => i.name).join(" · ")}
            {req.items.length > 3 && ` · +${req.items.length - 3}`}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setConfirming(true)} className="p-2 rounded-full"
            style={{ border: `1px solid ${C.rule}`, color: C.brickDeep }} title="Удалить черновик">
            <Trash2 size={14} />
          </button>
          {confirming && (
            <ConfirmDialog
              title={`Удалить черновик ${req.code}?`}
              message={`В нём ${req.items.length} позиций. Черновик будет удалён безвозвратно — восстановить его не получится.`}
              confirmLabel="Удалить черновик"
              onConfirm={() => { setConfirming(false); onDelete(); }}
              onCancel={() => setConfirming(false)} />
          )}
          <button onClick={onEdit}
            className="px-3 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5"
            style={{ border: `1px solid ${C.rule}`, background: "transparent" }}>
            <Pencil size={13} /> Продолжить
          </button>
          <button onClick={onSend} disabled={req.items.length === 0}
            className="px-3 py-2 rounded-full text-sm font-semibold flex items-center gap-1.5"
            style={{ background: req.items.length === 0 ? C.rule : C.brick, color: "#fff",
              opacity: req.items.length === 0 ? 0.6 : 1 }}>
            <Send size={13} /> Отправить
          </button>
        </div>
      </div>
    </div>
  );
}

function LineStatusBadge({ status, item }) {
  const m = lineStatusMeta[status]; if (!m) return null;
  // Для частичной приёмки показываем фактически принятое количество
  const extra = status === "partial" && item?.qtyReceived != null
    ? ` · ${item.qtyReceived} из ${item.qty}` : "";
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider whitespace-nowrap"
              style={{ background: m.bg, color: m.color, fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
      {m.label}{extra}
    </span>
  );
}

function RequestCard({ req, suppliers, branches, dimmed, canEdit, onEdit }) {
  const derived = deriveRequestStatus(req);
  const s = statusMeta[derived];
  const [open, setOpen] = useState(false);

  // Counts per status for header preview
  const counts = req.items.reduce((acc, it) => {
    acc[it.lineStatus] = (acc[it.lineStatus] || 0) + 1; return acc;
  }, {});

  return (
    <div className="rounded-2xl p-5 transition-all"
      style={{ background: C.paper, border: `1px solid ${C.rule}`, opacity: dimmed ? 0.75 : 1 }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex-1" style={{ minWidth: 200 }}>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2 py-0.5 rounded-full font-bold"
              style={{ background: s.bg, color: s.color, fontFamily: "'JetBrains Mono', monospace" }}>
              {s.label}
            </span>
            <span className="text-sm font-bold" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{req.code}</span>
            {req.urgency === "urgent" && (
              <span className="text-xs px-2 py-0.5 rounded-full flex items-center gap-1"
                style={{ background: C.brick, color: "#fff" }}>
                <AlertCircle size={11} /> Срочно
              </span>
            )}
          </div>
          <div className="mt-2 text-base" style={{ fontFamily: "'Fraunces', serif", fontWeight: 500 }}>
            {req.fromName} · {DEPT_META[req.fromRole].label}
            <span style={{ color: C.inkSoft, fontWeight: 400 }}>
              {" "}· филиал {branches.find((b) => b.id === req.branchId)?.name}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs" style={{ color: C.inkSoft }}>
            <span className="flex items-center gap-1"><Clock size={12} /> {fmtDate(req.createdAt)}</span>
            <span className="flex items-center gap-1"><Calendar size={12} /> нужно к {fmtDate(req.neededBy)}</span>
            <span className="flex items-center gap-1"><Package size={12} /> {req.items.length} позиций</span>
          </div>
          {/* Mini per-line summary if mixed */}
          {(counts.pending > 0 && (counts.ordered || counts.received || counts.partial || counts.missing || counts.returned)) && (
            <div className="flex gap-1.5 mt-2 flex-wrap">
              {counts.pending > 0 && <Pill text={`${counts.pending} ждут отправки`} bg={lineStatusMeta.pending.bg} color={lineStatusMeta.pending.color} />}
              {counts.ordered > 0 && <Pill text={`${counts.ordered} в заказе`} bg={lineStatusMeta.ordered.bg} color={lineStatusMeta.ordered.color} />}
              {counts.received > 0 && <Pill text={`${counts.received} принято`} bg={lineStatusMeta.received.bg} color={lineStatusMeta.received.color} />}
              {counts.partial > 0 && <Pill text={`${counts.partial} частично`} bg={lineStatusMeta.partial.bg} color={lineStatusMeta.partial.color} />}
              {counts.missing > 0 && <Pill text={`${counts.missing} не пришло`} bg={lineStatusMeta.missing.bg} color={lineStatusMeta.missing.color} />}
              {counts.returned > 0 && <Pill text={`${counts.returned} возврат`} bg={lineStatusMeta.returned.bg} color={lineStatusMeta.returned.color} />}
            </div>
          )}
          {req.notes && (
            <div className="mt-2 text-sm italic pl-3"
              style={{ color: C.inkSoft, borderLeft: `2px solid ${C.rule}` }}>{req.notes}</div>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          {canEdit && onEdit && derived !== "closed" && derived !== "cancelled" && (
            <button onClick={onEdit} className="p-2 rounded-full"
              style={{ border: `1px solid ${C.rule}`, color: C.inkSoft }} title="Редактировать заявку">
              <Pencil size={13} />
            </button>
          )}
          <button onClick={() => setOpen(!open)}
            className="text-xs font-semibold px-3 py-1.5 rounded-full"
            style={{ background: C.ruleSoft, color: C.ink }}>
            {open ? "Свернуть" : "Показать позиции"}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4 pt-4 border-t" style={{ borderColor: C.rule }}>
          <table className="w-full text-sm">
            <tbody>
              {req.items.map((it, i) => (
                <tr key={i} style={{ borderBottom: `1px dashed ${C.ruleSoft}` }}>
                  <td className="py-2 pr-2">{it.name}</td>
                  <td className="py-2 px-2 text-right whitespace-nowrap"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                    {it.qty > 0 ? <>{it.qty} {it.unit}</> : (
                      <span style={{ color: C.brickDeep, fontWeight: 700 }}>— {it.unit}</span>
                    )}
                  </td>
                  <td className="py-2 pl-2 text-xs text-right" style={{ color: C.inkSoft }}>
                    {suppliers.find((s) => s.id === it.supplierId)?.name || "—"}
                  </td>
                  <td className="py-2 pl-2"><LineStatusBadge status={it.lineStatus} item={it} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Pill({ text, bg, color }) {
  return (
    <span className="px-2 py-0.5 rounded-full font-semibold whitespace-nowrap"
              style={{ background: bg, color, fontSize: 11 }}>{text}</span>
  );
}

function ReceivingCard({ req, branches, onConfirm }) {
  // only items that are 'arrived' (notice from buyer) need decision
  const arrivedItems = req.items.filter((i) => i.lineStatus === "arrived");
  const [decisions, setDecisions] = useState(arrivedItems.map((i) => ({
    catId: i.catId, unit: i.unit, status: "received", qtyReceived: "",
  })));
  const [note, setNote] = useState("");

  const patchDecision = (catId, unit, patch) =>
    setDecisions((xs) => xs.map((x) => x.catId === catId && x.unit === unit ? { ...x, ...patch } : x));

  // «Частично» требует фактического количества: 0 < q < заявлено
  const partialInvalid = decisions.filter((d) => {
    if (d.status !== "partial") return false;
    const it = arrivedItems.find((i) => i.catId === d.catId && i.unit === d.unit);
    const q = Number(d.qtyReceived);
    return d.qtyReceived === "" || isNaN(q) || q <= 0 || q >= (Number(it?.qty) || 0);
  });
  const valid = partialInvalid.length === 0;

  return (
    <div className="rounded-xl p-4" style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="text-sm font-bold" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{req.code}</span>
        <span className="text-xs" style={{ color: C.inkSoft }}>
          {req.fromName} · {DEPT_META[req.fromRole].label} · {branches.find((b) => b.id === req.branchId)?.name}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {arrivedItems.map((it) => {
          const dec = decisions.find((d) => d.catId === it.catId && d.unit === it.unit);
          const cur = dec?.status;
          const qBad = cur === "partial" && partialInvalid.some((d) => d.catId === it.catId && d.unit === it.unit);
          return (
            <div key={`${it.catId}|${it.unit}`} className="flex flex-col gap-1.5 py-1"
              style={{ borderBottom: `1px dashed ${C.ruleSoft}` }}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex-1" style={{ minWidth: 160 }}>
                  <div className="text-sm font-medium">{it.name}</div>
                  <div className="text-xs" style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
                    заявлено: {it.qty} {it.unit}
                  </div>
                </div>
                <div className="flex gap-1 flex-wrap">
                  {[
                    { key: "received", label: "Принял", color: C.sage },
                    { key: "partial", label: "Частично", color: C.amber },
                    { key: "missing", label: "Нет", color: C.brick },
                    { key: "returned", label: "Возврат", color: C.slate },
                  ].map((b) => {
                    const active = cur === b.key;
                    return (
                      <button key={b.key} onClick={() => patchDecision(it.catId, it.unit, { status: b.key })}
                        className="text-xs px-2.5 py-1 rounded-full font-semibold"
                        style={{ background: active ? b.color : "transparent", color: active ? "#fff" : b.color,
                          border: `1px solid ${b.color}` }}>{b.label}</button>
                    );
                  })}
                </div>
              </div>
              {cur === "partial" && (
                <div className="flex items-center gap-2 self-end flex-wrap">
                  <span className="text-xs" style={{ color: C.amberDeep }}>пришло фактически:</span>
                  <input type="number" min="0" step="any" value={dec.qtyReceived}
                    onChange={(e) => patchDecision(it.catId, it.unit, { qtyReceived: e.target.value })}
                    placeholder="0"
                    className="w-20 px-2 py-1 rounded-lg text-sm text-right"
                    style={{ background: C.cream, fontFamily: "'JetBrains Mono', monospace",
                      border: `1.5px solid ${qBad ? C.brick : C.amber}` }} />
                  <span className="text-xs" style={{ color: C.inkSoft }}>из {it.qty} {it.unit}</span>
                  {qBad && (
                    <span className="text-xs" style={{ color: C.brickDeep }}>
                      укажите число больше 0 и меньше {it.qty}
                    </span>
                  )}
                </div>
              )}
              {cur === "returned" && (
                <div className="text-xs self-end" style={{ color: C.slate }}>
                  Товар приехал, но не принят (брак/пересорт) и уехал обратно поставщику
                </div>
              )}
            </div>
          );
        })}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)}
        placeholder="Комментарий к приёмке (необязательно)"
        className="w-full mt-3 p-2 rounded-lg text-sm"
        style={{ background: C.cream, border: `1px solid ${C.rule}`, resize: "vertical" }} rows={2} />
      <button onClick={() => valid && onConfirm(
          decisions.map((d) => ({ ...d, qtyReceived: d.status === "partial" ? Number(d.qtyReceived) : null })),
          note)}
        disabled={!valid}
        className="mt-3 w-full py-2 rounded-full text-sm font-semibold"
        style={{ background: valid ? C.ink : C.rule, color: C.paper, opacity: valid ? 1 : 0.6 }}>
        {valid ? "Подтвердить приёмку" : "Укажите фактическое количество для «Частично»"}
      </button>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-2xl p-8 text-center"
      style={{ background: C.paper, border: `1px dashed ${C.rule}`, color: C.inkSoft }}>
      <div className="text-sm" style={{ fontFamily: "'Fraunces', serif", fontStyle: "italic" }}>{text}</div>
    </div>
  );
}

// ============ Buyer view ============
function BuyerView({ currentUser, requests, pos, suppliers, branches, catalog, categories, companyName,
  updateRequest, updateItemQty, createPurchaseOrder, markPOArrived, switchLineSupplier,
  flash, openCreate, openEdit }) {
  const [tab, setTab] = useState("incoming");
  // Period filter: today | tomorrow | week | all | custom
  const [period, setPeriod] = useState("week");
  const [customFrom, setCustomFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [customTo, setCustomTo] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  // Category filter
  const [activeCategory, setActiveCategory] = useState(null);
  const [sendModal, setSendModal] = useState(null);

  // Helper: does a date fall within current period?
  const inPeriod = useCallback((iso) => {
    if (period === "all") return true;
    const d = daysFromToday(iso);
    if (period === "today") return d <= 0;
    if (period === "tomorrow") return d <= 1;
    if (period === "week") return d <= 7;
    if (period === "custom") {
      const t = new Date(iso); t.setHours(0,0,0,0);
      const f = new Date(customFrom); f.setHours(0,0,0,0);
      const to = new Date(customTo); to.setHours(23,59,59,999);
      return t >= f && t <= to;
    }
    return true;
  }, [period, customFrom, customTo]);

  // ---- Line-level views ----
  // All pending lines (waiting to be sent), enriched with category metadata
  const allPendingLines = useMemo(() => {
    const lines = [];
    requests.forEach((r) => {
      if (r.status !== "active") return;
      r.items.forEach((it) => {
        if (it.lineStatus !== "pending") return;
        const cat = catalog.find((c) => c.id === it.catId);
        lines.push({ ...it, category: catNameOf(categories, cat?.categoryId),
          reqId: r.id, reqCode: r.code, branchId: r.branchId,
          fromRole: r.fromRole, fromName: r.fromName, neededBy: r.neededBy, urgency: r.urgency });
      });
    });
    return lines;
  }, [requests, catalog, categories]);

  // Apply period
  const periodLines = useMemo(() => allPendingLines.filter((l) => inPeriod(l.neededBy)),
    [allPendingLines, inPeriod]);

  // Apply category filter
  const filteredLines = useMemo(() => {
    if (!activeCategory) return periodLines;
    return periodLines.filter((l) => l.category === activeCategory);
  }, [periodLines, activeCategory]);

  // Categories present in current period (with counts) — for chips
  const categoriesInPeriod = useMemo(() => {
    const counts = {};
    periodLines.forEach((l) => {
      counts[l.category] = (counts[l.category] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [periodLines]);

  // Group filtered lines by supplier → branch
  const bySupplier = useMemo(() => {
    const grouped = {};
    filteredLines.forEach((l) => {
      const sid = l.supplierId || "unknown";
      if (!grouped[sid]) grouped[sid] = { supplierId: sid, byBranch: {} };
      if (!grouped[sid].byBranch[l.branchId]) grouped[sid].byBranch[l.branchId] = [];
      grouped[sid].byBranch[l.branchId].push(l);
    });
    return Object.values(grouped);
  }, [filteredLines]);

  // Outside-period lines per supplier (muted display)
  const outsidePeriodBySupplier = useMemo(() => {
    if (period === "all") return {};
    const out = {};
    allPendingLines.forEach((l) => {
      if (inPeriod(l.neededBy)) return;
      if (activeCategory && l.category !== activeCategory) return;
      const sid = l.supplierId || "unknown";
      if (!out[sid]) out[sid] = [];
      out[sid].push(l);
    });
    return out;
  }, [allPendingLines, inPeriod, period, activeCategory]);

  // POs by line activity:
  // "В заказе"   — есть хоть одна 'ordered' (и нет ни одной 'arrived' = всё ещё ждём поставщика)
  // "На приёмке" — есть хоть одна 'arrived' (закупщик отметил, что приехало)
  // POs где все строки уже received/partial/missing — закрыты, в архив
  const activePOs = useMemo(() => {
    return pos.filter((po) => {
      const lines = po.itemRefs.map((ref) => {
        const r = requests.find((rr) => rr.id === ref.reqId);
        return r ? r.items.find((it) => it.catId === ref.catId) : null;
      }).filter(Boolean);
      if (lines.length === 0) return false;
      const anyArrived = lines.some((l) => l.lineStatus === "arrived");
      const anyOrdered = lines.some((l) => l.lineStatus === "ordered");
      // активные = ещё не отправлены на приёмку
      return anyOrdered && !anyArrived;
    });
  }, [pos, requests]);

  const receivingPOs = useMemo(() => {
    return pos.filter((po) => {
      const lines = po.itemRefs.map((ref) => {
        const r = requests.find((rr) => rr.id === ref.reqId);
        return r ? r.items.find((it) => it.catId === ref.catId) : null;
      }).filter(Boolean);
      if (lines.length === 0) return false;
      const anyArrived = lines.some((l) => l.lineStatus === "arrived");
      // На приёмке: есть приехавшие позиции, ждём подтверждения сторон
      return anyArrived;
    });
  }, [pos, requests]);

  const archive = requests.filter((r) => ["closed", "cancelled", "deleted"].includes(deriveRequestStatus(r)));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            {currentUser.role === "admin" ? "Режим администратора" : "Рабочее место закупщика"}
          </div>
          <h2 className="text-2xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
            Все заявки по компании в одном месте
          </h2>
        </div>
        <button onClick={openCreate}
          className="px-4 py-2.5 rounded-full flex items-center gap-2 text-sm font-semibold shadow-sm"
          style={{ background: C.brick, color: "#fff" }}>
          <Plus size={16} /> Новая заявка за отдел
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryTile label="Ждут отправки" count={allPendingLines.length} suffix="позиций" color={C.brick}
          active={tab === "incoming"} onClick={() => setTab("incoming")} />
        <SummaryTile label="В заказе" count={activePOs.length} suffix="заказов" color={C.amberDeep}
          active={tab === "inorder"} onClick={() => setTab("inorder")} />
        <SummaryTile label="На приёмке" count={receivingPOs.length} suffix="заказов" color={C.slate}
          active={tab === "receiving"} onClick={() => setTab("receiving")} />
        <SummaryTile label="Архив" count={archive.length} suffix="заявок" color={C.sageDeep}
          active={tab === "archive"} onClick={() => setTab("archive")} />
      </div>

      {tab === "incoming" && (
        <div className="flex flex-col gap-4">
          {/* Period selector */}
          <div className="rounded-2xl p-3 flex flex-col gap-2"
            style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider flex items-center gap-1"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
                <Calendar size={12} /> Период:
              </span>
              {[
                { k: "today", label: "Сегодня" },
                { k: "tomorrow", label: "+ завтра" },
                { k: "week", label: "+ неделя" },
                { k: "all", label: "Все, включая будущие" },
                { k: "custom", label: "Свой период" },
              ].map((o) => (
                <ToggleChip key={o.k} label={o.label} active={period === o.k} onClick={() => setPeriod(o.k)} />
              ))}
              <span className="ml-auto text-xs" style={{ color: C.inkSoft }}>
                {filteredLines.length} в фильтре · скрыто {allPendingLines.length - filteredLines.length}
              </span>
            </div>
            {period === "custom" && (
              <div className="flex items-center gap-2 flex-wrap pt-2"
                style={{ borderTop: `1px dashed ${C.ruleSoft}` }}>
                <span className="text-xs" style={{ color: C.inkSoft }}>с</span>
                <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm"
                  style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
                <span className="text-xs" style={{ color: C.inkSoft }}>по</span>
                <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-sm"
                  style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
              </div>
            )}
          </div>

          {/* Category filter */}
          {categoriesInPeriod.length > 0 && (
            <div className="rounded-2xl p-3 flex items-center gap-2 flex-wrap"
              style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
              <span className="text-xs uppercase tracking-wider flex items-center gap-1"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
                <Tag size={12} /> Категория:
              </span>
              <ToggleChip label={`Все (${periodLines.length})`} active={!activeCategory}
                onClick={() => setActiveCategory(null)} />
              {categoriesInPeriod.map(([cat, count]) => (
                <ToggleChip key={cat} label={`${cat} (${count})`} active={activeCategory === cat}
                  onClick={() => setActiveCategory(activeCategory === cat ? null : cat)} />
              ))}
            </div>
          )}

          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-lg" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
              Списки по поставщикам
              {activeCategory && (
                <span className="ml-2 text-sm font-normal" style={{ color: C.inkSoft }}>
                  · только {activeCategory}
                </span>
              )}
            </h3>
            <div className="text-xs" style={{ color: C.inkSoft }}>
              ✏️ количество кликается · → «Сформировать заказ» откроет окно с галочками по позициям
            </div>
          </div>

          {bySupplier.length === 0 && <EmptyState text="В этом фильтре позиций нет. Расширьте период или сбросьте категорию." />}

          {bySupplier.map((grp) => {
            const sup = suppliers.find((s) => s.id === grp.supplierId);
            const outsideForThis = outsidePeriodBySupplier[grp.supplierId] || [];
            return (
              <SupplierGroup key={grp.supplierId} supplier={sup} branches={branches} byBranch={grp.byBranch}
                outsideHorizon={outsideForThis} catalog={catalog} suppliers={suppliers}
                onSend={() => setSendModal({ supplier: sup, byBranch: grp.byBranch })}
                onEditRequest={(reqId) => { const req = requests.find((r) => r.id === reqId); if (req) openEdit(req); }}
                onUpdateQty={updateItemQty} onSwitchSupplier={switchLineSupplier} />
            );
          })}
        </div>
      )}

      {tab === "inorder" && (
        <POList pos={activePOs} requests={requests} suppliers={suppliers} branches={branches}
          onMarkArrived={markPOArrived} mode="ordered" />
      )}

      {tab === "receiving" && (
        <POList pos={receivingPOs} requests={requests} suppliers={suppliers} branches={branches} mode="receiving" />
      )}

      {tab === "archive" && (
        <div className="flex flex-col gap-3">
          {archive.length === 0 && <EmptyState text="Архив пуст." />}
          {archive.map((r) => (
            <RequestCard key={r.id} req={r} suppliers={suppliers} branches={branches} dimmed />
          ))}
        </div>
      )}

      {sendModal && (
        <SendToSupplierModal {...sendModal} branches={branches} companyName={companyName}
          onClose={() => setSendModal(null)}
          onConfirm={(selectedKeys) => {
            const branchIds = [...new Set(selectedKeys.map((k) => k.branchId))];
            createPurchaseOrder(sendModal.supplier.id, branchIds, selectedKeys);
            setSendModal(null);
          }} />
      )}
    </div>
  );
}

function SummaryTile({ label, count, suffix, color, active, onClick }) {
  return (
    <button onClick={onClick} className="text-left rounded-2xl p-4 transition-all"
      style={{ background: active ? C.ink : C.paper, color: active ? C.paper : C.ink,
        border: `1px solid ${active ? C.ink : C.rule}` }}>
      <div className="text-4xl flex items-baseline gap-1.5"
        style={{ fontFamily: "'Fraunces', serif", fontWeight: 600,
          color: active ? "#fff" : color, letterSpacing: "-0.02em" }}>
        {count}
        {suffix && <span className="text-xs font-normal" style={{
          fontFamily: "'Manrope', sans-serif", color: active ? "#ffffffaa" : C.inkSoft }}>{suffix}</span>}
      </div>
      <div className="text-xs uppercase tracking-wider mt-1"
        style={{ fontFamily: "'JetBrains Mono', monospace", opacity: active ? 0.7 : 0.6 }}>
        {label}
      </div>
    </button>
  );
}

// Inline editable quantity cell
function InlineQty({ value, unit, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef(null);
  useEffect(() => { setDraft(value); }, [value]);
  useEffect(() => { if (editing && inputRef.current) { inputRef.current.focus(); inputRef.current.select(); } }, [editing]);
  const commit = () => {
    const n = Number(draft);
    if (!isNaN(n) && n !== Number(value)) onSave(n);
    setEditing(false);
  };
  if (editing) {
    return (
      <div className="inline-flex items-center gap-1 rounded-lg px-1"
        style={{ background: "#fff", border: `1.5px solid ${C.brick}` }}>
        <input ref={inputRef} type="number" value={draft} min="0" step="any"
          onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") { setDraft(value); setEditing(false); }
          }}
          className="w-16 px-1 py-0.5 text-sm text-right bg-transparent outline-none"
          style={{ fontFamily: "'JetBrains Mono', monospace" }} />
        <span className="text-xs" style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>{unit}</span>
      </div>
    );
  }
  const isZero = Number(value) === 0;
  return (
    <button onClick={() => setEditing(true)}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-sm hover:bg-black/5 group"
      style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {isZero ? (
        <span style={{ color: C.brickDeep, fontWeight: 700 }}>— {unit}</span>
      ) : (
        <span>{value} {unit}</span>
      )}
      <Pencil size={10} style={{ color: C.inkSoft, opacity: 0.5 }} className="group-hover:opacity-100" />
    </button>
  );
}

function SupplierGroup({ supplier, branches, byBranch, outsideHorizon, catalog, suppliers,
  onSend, onEditRequest, onUpdateQty, onSwitchSupplier }) {
  const [open, setOpen] = useState(true);
  if (!supplier) return null;
  const Ch = supplier.channel === "email" ? FileText : MessageCircle;
  const totalPositions = Object.values(byBranch).reduce((s, arr) => s + arr.length, 0);

  return (
    <div className="rounded-2xl overflow-hidden"
      style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
      <div className="px-5 py-4 flex items-center justify-between flex-wrap gap-3"
        style={{ background: C.ruleSoft }}>
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={() => setOpen(!open)} className="p-1 rounded-full hover:bg-black/5">
            <ChevronRight size={18}
              style={{ transform: open ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 0.2s" }} />
          </button>
          <div className="min-w-0">
            <div className="text-lg" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
              {supplier.name}
            </div>
            <div className="text-xs flex items-center gap-1 flex-wrap"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
              <Ch size={11} /> {supplier.contact} · {totalPositions} позиций ·{" "}
              {Object.keys(byBranch).length} {Object.keys(byBranch).length === 1 ? "филиал" : "филиалов"}
            </div>
          </div>
        </div>
        <button onClick={onSend} disabled={totalPositions === 0}
          className="px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-2"
          style={{ background: totalPositions === 0 ? C.rule : C.ink, color: C.paper,
            opacity: totalPositions === 0 ? 0.5 : 1 }}>
          <Send size={14} /> Сформировать заказ
        </button>
      </div>
      {open && (
        <div className="px-5 py-4 flex flex-col gap-4">
          {Object.entries(byBranch).map(([bid, items]) => {
            const branch = branches.find((b) => b.id === bid);
            const byRole = {};
            items.forEach((it) => {
              if (!byRole[it.fromRole]) byRole[it.fromRole] = [];
              byRole[it.fromRole].push(it);
            });
            return (
              <div key={bid} className="rounded-xl p-3"
                style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <MapPin size={14} style={{ color: C.inkSoft }} />
                  <div className="text-sm font-bold">Филиал {branch?.name}</div>
                  <div className="text-xs" style={{ color: C.inkSoft }}>{branch?.address}</div>
                </div>
                {Object.entries(byRole).map(([roleKey, arr]) => {
                  const Rm = DEPT_META[roleKey];
                  return (
                    <div key={roleKey} className="mt-2">
                      <div className="text-xs uppercase tracking-wider mb-1 flex items-center gap-1"
                        style={{ color: Rm.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                        <Rm.icon size={12} />{Rm.label}
                      </div>
                      <table className="w-full text-sm">
                        <tbody>
                          {arr.map((it, i) => {
                            const d = daysFromToday(it.neededBy);
                            const dateColor = d <= 0 ? C.brick : d <= 1 ? C.amberDeep : C.inkSoft;
                            // Резервный поставщик: если у товара он задан — позицию можно
                            // передать ему (или вернуть основному)
                            const catItem = catalog?.find((c) => c.id === it.catId);
                            const altId = catItem
                              ? (it.supplierId === catItem.supplierId
                                  ? catItem.backupSupplierId
                                  : catItem.supplierId)
                              : null;
                            const alt = altId ? suppliers?.find((s) => s.id === altId) : null;
                            const toBackup = catItem && it.supplierId === catItem.supplierId;
                            return (
                              <tr key={i} style={{ borderTop: `1px dashed ${C.ruleSoft}` }}>
                                <td className="py-1.5 pr-2">
                                  <div>{it.name}</div>
                                  {it.category && (
                                    <div className="uppercase tracking-wider mt-0.5"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
                                      {it.category}
                                    </div>
                                  )}
                                  {alt && (
                                    <button
                                      onClick={() => onSwitchSupplier(it.reqId, it.catId, it.unit, alt.id)}
                                      title={toBackup
                                        ? `Передать резервному поставщику: ${alt.name}`
                                        : `Вернуть основному поставщику: ${alt.name}`}
                                      className="mt-1 px-2 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 hover:opacity-80"
                                      style={{ background: toBackup ? "#fbefd3" : "#e0ebd8",
                                        color: toBackup ? C.amberDeep : C.sageDeep,
                                        border: `1px solid ${toBackup ? C.amber : C.sage}` }}>
                                      <ArrowLeftRight size={10} />
                                      {toBackup ? `резерв: ${alt.name}` : `основной: ${alt.name}`}
                                    </button>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                  <InlineQty value={it.qty} unit={it.unit}
                                    onSave={(q) => onUpdateQty(it.reqId, it.catId, it.unit, q)} />
                                </td>
                                <td className="py-1.5 px-2 text-xs whitespace-nowrap"
                                  style={{ color: dateColor, fontFamily: "'JetBrains Mono', monospace" }}>
                                  {fmtDate(it.neededBy)}
                                </td>
                                <td className="py-1.5 pl-2 text-xs text-right" style={{ color: C.inkSoft }}>
                                  <div className="flex items-center gap-1 justify-end">
                                    <button onClick={() => onEditRequest(it.reqId)}
                                      className="underline hover:no-underline"
                                      style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                                      {it.reqCode}
                                    </button>
                                    <button onClick={() => onEditRequest(it.reqId)}
                                      className="p-1 rounded-full hover:bg-black/5">
                                      <Pencil size={10} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            );
          })}

          {outsideHorizon && outsideHorizon.length > 0 && (
            <details className="rounded-xl p-3"
              style={{ background: "#f8f4ea", border: `1px dashed ${C.rule}` }}>
              <summary className="text-xs cursor-pointer flex items-center gap-2"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                <Calendar size={11} />
                Ещё {outsideHorizon.length} позиций — за пределами текущего горизонта (на будущее)
              </summary>
              <div className="mt-2">
                <table className="w-full text-xs" style={{ color: C.inkSoft }}>
                  <tbody>
                    {outsideHorizon.map((it, i) => (
                      <tr key={i}>
                        <td className="py-0.5 pr-2">{it.name}</td>
                        <td className="py-0.5 px-2 whitespace-nowrap"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}>{it.qty} {it.unit}</td>
                        <td className="py-0.5 pl-2 whitespace-nowrap"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}>{fmtDate(it.neededBy)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

// ============ Active/Receiving PO list ============
function POList({ pos, requests, suppliers, branches, mode, onMarkArrived }) {
  if (pos.length === 0) {
    return <EmptyState text={mode === "ordered" ? "Нет активных заказов." : "Нет заказов на приёмке."} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {pos.map((po) => {
        const sup = suppliers.find((s) => s.id === po.supplierId);
        // Resolve actual lines
        const lines = [];
        po.itemRefs.forEach((ref) => {
          const r = requests.find((r) => r.id === ref.reqId);
          if (!r) return;
          const it = r.items.find((it) => it.catId === ref.catId);
          if (it) lines.push({ ...it, reqCode: r.code, branchId: r.branchId, fromRole: r.fromRole });
        });
        const linesByBranch = {};
        lines.forEach((l) => {
          if (!linesByBranch[l.branchId]) linesByBranch[l.branchId] = [];
          linesByBranch[l.branchId].push(l);
        });
        const allOrdered = lines.every((l) => l.lineStatus === "ordered");
        const anyArrived = lines.some((l) => l.lineStatus === "arrived");

        return (
          <div key={po.id} className="rounded-2xl p-5"
            style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
            <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs px-2 py-0.5 rounded-full font-bold"
                    style={{ background: anyArrived ? statusMeta.receiving.bg : statusMeta.ordered.bg,
                      color: anyArrived ? statusMeta.receiving.color : statusMeta.ordered.color,
                      fontFamily: "'JetBrains Mono', monospace" }}>
                    {anyArrived ? "На приёмке" : "В заказе"}
                  </span>
                  <span className="text-sm font-bold" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                    PO-{po.codeNum ?? po.id.slice(0, 6)}
                  </span>
                </div>
                <div className="mt-1" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
                  {sup?.name}
                </div>
                <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  Создан {fmtDate(po.createdAt)} · {lines.length} позиций ·{" "}
                  {po.branchIds.map((id) => branches.find((b) => b.id === id)?.name).join(", ")}
                </div>
              </div>
              {mode === "ordered" && allOrdered && (
                <button onClick={() => onMarkArrived(po.id)}
                  className="px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-2"
                  style={{ background: C.slate, color: "#fff" }}>
                  <Truck size={14} /> Пришло — на приёмку
                </button>
              )}
            </div>
            {Object.entries(linesByBranch).map(([bid, brLines]) => {
              const branch = branches.find((b) => b.id === bid);
              return (
                <div key={bid} className="mt-2 rounded-xl p-3"
                  style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
                  <div className="text-xs font-bold mb-1 flex items-center gap-1">
                    <MapPin size={11} style={{ color: C.inkSoft }} /> Филиал {branch?.name}
                  </div>
                  <table className="w-full text-sm">
                    <tbody>
                      {brLines.map((l, i) => (
                        <tr key={i} style={{ borderTop: `1px dashed ${C.ruleSoft}` }}>
                          <td className="py-1 pr-2">{l.name}</td>
                          <td className="py-1 px-2 text-right whitespace-nowrap"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}>{l.qty} {l.unit}</td>
                          <td className="py-1 pl-2 text-xs" style={{ color: C.inkSoft }}>
                            <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{l.reqCode}</span>{" "}
                            · {DEPT_META[l.fromRole]?.label}
                          </td>
                          <td className="py-1 pl-2"><LineStatusBadge status={l.lineStatus} item={l} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ============ Hold-to-confirm button ============
function HoldButton({ label, onConfirm, disabled, holdMs = 1500, color = C.brick }) {
  const [pressing, setPressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef(null);
  const startedAt = useRef(null);

  const start = () => {
    if (disabled) return;
    setPressing(true);
    startedAt.current = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startedAt.current;
      const p = Math.min(1, elapsed / holdMs);
      setProgress(p);
      if (p >= 1) {
        clearInterval(timerRef.current);
        setPressing(false);
        setProgress(0);
        onConfirm();
      }
    };
    timerRef.current = setInterval(tick, 30);
  };

  const cancel = () => {
    setPressing(false);
    setProgress(0);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  return (
    <button
      onMouseDown={start} onMouseUp={cancel} onMouseLeave={cancel}
      onTouchStart={(e) => { e.preventDefault(); start(); }} onTouchEnd={cancel} onTouchCancel={cancel}
      disabled={disabled}
      className="relative overflow-hidden flex-1 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 justify-center select-none"
      style={{ background: disabled ? C.rule : color, color: "#fff", opacity: disabled ? 0.5 : 1,
        minWidth: 220, touchAction: "none" }}>
      {/* progress fill */}
      <div className="absolute inset-y-0 left-0"
        style={{ width: `${progress * 100}%`, background: "rgba(255,255,255,0.25)",
          transition: pressing ? "none" : "width 0.2s" }} />
      <span className="relative z-10 flex items-center gap-2">
        {pressing ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
        {pressing ? "Удерживайте..." : label}
      </span>
    </button>
  );
}

// Compact pill-shaped hold button for inline destructive actions
function HoldChip({ label, pressingLabel, onConfirm, holdMs = 1200,
  color = C.brick, bg = C.ruleSoft, textColor = C.ink, icon }) {
  const [pressing, setPressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef(null);
  const startedAt = useRef(null);
  const start = (e) => {
    if (e) e.preventDefault();
    setPressing(true);
    startedAt.current = Date.now();
    timerRef.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - startedAt.current) / holdMs);
      setProgress(p);
      if (p >= 1) {
        clearInterval(timerRef.current);
        setPressing(false); setProgress(0);
        onConfirm();
      }
    }, 30);
  };
  const cancel = () => {
    setPressing(false); setProgress(0);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);
  const Icon = icon;
  return (
    <button
      onMouseDown={start} onMouseUp={cancel} onMouseLeave={cancel}
      onTouchStart={start} onTouchEnd={cancel} onTouchCancel={cancel}
      className="relative overflow-hidden text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5 select-none"
      style={{ background: pressing ? color : bg, color: pressing ? "#fff" : textColor,
        touchAction: "none", transition: pressing ? "none" : "background 0.15s, color 0.15s" }}>
      <div className="absolute inset-y-0 left-0"
        style={{ width: `${progress * 100}%`, background: "rgba(255,255,255,0.3)",
          transition: pressing ? "none" : "width 0.2s" }} />
      <span className="relative z-10 flex items-center gap-1.5">
        {Icon && <Icon size={12} />}
        {pressing ? (pressingLabel || "Удерживайте...") : label}
      </span>
    </button>
  );
}

// ============ Send to supplier modal ============
function SendToSupplierModal({ supplier, byBranch, branches, companyName, onClose, onConfirm }) {
  const [format, setFormat] = useState("text");
  const today = new Date().toLocaleDateString("ru-RU");

  // Build initial selection: all lines selected by default
  const allKeys = useMemo(() => {
    const keys = [];
    Object.entries(byBranch).forEach(([bid, items]) => {
      items.forEach((it) => keys.push({
        reqId: it.reqId, catId: it.catId, unit: it.unit, branchId: bid,
      }));
    });
    return keys;
  }, [byBranch]);

  const [selected, setSelected] = useState(() =>
    new Set(allKeys.map((k) => `${k.reqId}|${k.catId}|${k.unit}`)));

  const isSel = (k) => selected.has(`${k.reqId}|${k.catId}|${k.unit}`);
  const toggle = (k) => {
    setSelected((s) => {
      const n = new Set(s);
      const key = `${k.reqId}|${k.catId}|${k.unit}`;
      if (n.has(key)) n.delete(key); else n.add(key);
      return n;
    });
  };
  const allSelected = selected.size === allKeys.length && allKeys.length > 0;
  const noneSelected = selected.size === 0;
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(allKeys.map((k) => `${k.reqId}|${k.catId}|${k.unit}`)));
  };

  // Aggregated supplier-facing list (only selected lines)
  const aggregatedByBranch = useMemo(() => {
    const out = {};
    Object.entries(byBranch).forEach(([bid, items]) => {
      const agg = {};
      items.forEach((it) => {
        if (!isSel({ reqId: it.reqId, catId: it.catId, unit: it.unit })) return;
        const k = it.catId + "|" + it.unit;
        if (!agg[k]) agg[k] = { name: it.name, unit: it.unit, qty: 0 };
        agg[k].qty += Number(it.qty) || 0;
      });
      const list = Object.values(agg);
      if (list.length > 0) out[bid] = list;
    });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byBranch, selected]);

  const textList = useMemo(() => {
    let out = `${companyName}\n`;
    out += `Поставщик: ${supplier.name}\n`;
    out += `Дата: ${today}\n\n`;
    Object.entries(aggregatedByBranch).forEach(([bid, list]) => {
      const branch = branches.find((b) => b.id === bid);
      out += `━━━━━━━━━━━━━━━━━━━\n`;
      out += `Филиал: ${branch?.name}\n`;
      out += `Адрес: ${branch?.address}\n\n`;
      list.forEach((i, idx) => {
        const qty = i.qty > 0 ? `${i.qty} ${i.unit}` : `? ${i.unit} (уточнить)`;
        out += `${idx + 1}. ${i.name} — ${qty}\n`;
      });
      out += "\n";
    });
    out += `Прошу подтвердить наличие и сроки доставки по каждому филиалу.`;
    return out;
  }, [supplier, aggregatedByBranch, branches, today, companyName]);

  const copyText = () => copyToClipboard(textList);

  const buildSelectedKeys = () => allKeys.filter((k) => isSel(k));

  const totalSelected = selected.size;

  // Validation: any selected line with qty <= 0
  const invalidLines = useMemo(() => {
    const out = [];
    Object.entries(byBranch).forEach(([bid, items]) => {
      items.forEach((it) => {
        if (!isSel({ reqId: it.reqId, catId: it.catId, unit: it.unit })) return;
        if (!(Number(it.qty) > 0)) {
          out.push({ name: it.name, unit: it.unit, branchId: bid,
            reqId: it.reqId, catId: it.catId, reqCode: it.reqCode });
        }
      });
    });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byBranch, selected]);

  const hasInvalid = invalidLines.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ background: "rgba(28,25,21,0.45)", backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl overflow-hidden grid"
        style={{ background: C.paper, border: `1px solid ${C.rule}`,
          gridTemplateRows: "auto 1fr auto",
          maxHeight: "92dvh", height: "auto" }} onClick={(e) => e.stopPropagation()}>

        <div className="flex-none px-5 py-4 flex items-center justify-between border-b"
          style={{ background: C.paper, borderColor: C.rule }}>
          <div>
            <div className="text-xs uppercase tracking-wider"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
              Формирование заказа поставщику
            </div>
            <h3 className="text-xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
              {supplier.name}
            </h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-black/5"><X size={18} /></button>
        </div>

        <div className="min-h-0 overflow-y-auto p-5 flex flex-col gap-4">
          {/* Step 1: select lines */}
          <div className="rounded-2xl p-4"
            style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
              <div>
                <div className="text-xs uppercase tracking-wider"
                  style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                  Шаг 1 · Выберите позиции в этот заказ
                </div>
                <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  Снимите галку с тех, что заказывать рано или у другого поставщика. По умолчанию выбрано всё в горизонте.
                </div>
              </div>
              <button onClick={toggleAll}
                className="text-xs px-3 py-1.5 rounded-full font-semibold"
                style={{ background: C.ruleSoft, color: C.ink }}>
                {allSelected ? "Снять все" : "Выбрать все"}
              </button>
            </div>

            <div className="flex flex-col gap-3 mt-3">
              {Object.entries(byBranch).map(([bid, items]) => {
                const branch = branches.find((b) => b.id === bid);
                const byRole = {};
                items.forEach((it) => {
                  if (!byRole[it.fromRole]) byRole[it.fromRole] = [];
                  byRole[it.fromRole].push(it);
                });
                return (
                  <div key={bid} className="rounded-xl p-3"
                    style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
                    <div className="flex items-center gap-2 mb-2">
                      <MapPin size={13} style={{ color: C.inkSoft }} />
                      <div className="text-sm font-bold">Филиал {branch?.name}</div>
                    </div>
                    {Object.entries(byRole).map(([roleKey, arr]) => {
                      const Rm = DEPT_META[roleKey];
                      return (
                        <div key={roleKey} className="mt-2">
                          <div className="text-xs uppercase tracking-wider mb-1 flex items-center gap-1"
                            style={{ color: Rm.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                            <Rm.icon size={11} />{Rm.label}
                          </div>
                          {arr.map((it, i) => {
                            const sel = isSel({ reqId: it.reqId, catId: it.catId, unit: it.unit });
                            const d = daysFromToday(it.neededBy);
                            const dateColor = d <= 0 ? C.brick : d <= 1 ? C.amberDeep : C.inkSoft;
                            const isInvalid = sel && !(Number(it.qty) > 0);
                            return (
                              <label key={i}
                                className="flex items-center gap-2 py-1.5 px-1 cursor-pointer rounded"
                                style={{ borderTop: i === 0 ? "none" : `1px dashed ${C.ruleSoft}`,
                                  background: isInvalid ? "#fbe8df80" : "transparent" }}>
                                <input type="checkbox" checked={sel}
                                  onChange={() => toggle({ reqId: it.reqId, catId: it.catId, unit: it.unit })}
                                  className="w-4 h-4 flex-none accent-current"
                                  style={{ accentColor: C.brick }} />
                                <span className="flex-1 text-sm" style={{ opacity: sel ? 1 : 0.55 }}>
                                  {it.name}
                                </span>
                                <span className="text-sm whitespace-nowrap"
                                  style={{ fontFamily: "'JetBrains Mono', monospace", opacity: sel ? 1 : 0.55 }}>
                                  {it.qty > 0 ? <>{it.qty} {it.unit}</> : (
                                    <span style={{ color: C.brickDeep, fontWeight: 700 }}>— {it.unit}</span>
                                  )}
                                </span>
                                <span className="text-xs whitespace-nowrap"
                                  style={{ color: dateColor, fontFamily: "'JetBrains Mono', monospace",
                                    opacity: sel ? 1 : 0.55 }}>
                                  {fmtDate(it.neededBy)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="text-xs mt-3 px-2 py-1.5 rounded-lg"
              style={{ background: totalSelected > 0 ? "#e0ebd8" : C.ruleSoft,
                color: totalSelected > 0 ? C.sageDeep : C.inkSoft }}>
              Выбрано: {totalSelected} из {allKeys.length} позиций
            </div>
          </div>

          {/* Validation warning */}
          {hasInvalid && (
            <div className="rounded-2xl p-4 flex items-start gap-3"
              style={{ background: "#fbe8df", border: `1px solid ${C.brick}` }}>
              <AlertTriangle size={18} className="flex-none mt-0.5" style={{ color: C.brickDeep }} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold" style={{ color: C.brickDeep }}>
                  Сначала проставьте количество — нельзя отправлять «нули»
                </div>
                <div className="text-xs mt-1" style={{ color: C.brickDeep, opacity: 0.85 }}>
                  Поставщику не должны уходить позиции без количества. Уточните у заказчика
                  или впишите вручную, нажав на «—» в строке.
                </div>
                <div className="mt-2 flex flex-col gap-0.5">
                  {invalidLines.map((il, i) => {
                    const branch = branches.find((b) => b.id === il.branchId);
                    return (
                      <div key={i} className="text-xs flex items-center gap-1.5"
                        style={{ color: C.brickDeep, fontFamily: "'JetBrains Mono', monospace" }}>
                        <span>•</span>
                        <span style={{ fontWeight: 700 }}>{il.name}</span>
                        <span style={{ opacity: 0.7 }}>· {branch?.name}</span>
                        <span style={{ opacity: 0.7 }}>· {il.reqCode}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: preview & format */}
          <div className="rounded-2xl p-4"
            style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
            <div className="text-xs uppercase tracking-wider mb-2"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
              Шаг 2 · Превью для поставщика
            </div>
            <div className="flex gap-2 mb-3">
              {[
                { key: "text", label: "Текст в мессенджер", icon: MessageCircle },
                { key: "pdf", label: "PDF-макет", icon: FileText },
              ].map((f) => {
                const active = format === f.key; const I = f.icon;
                return (
                  <button key={f.key} onClick={() => setFormat(f.key)}
                    className="flex-1 px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 justify-center"
                    style={{ background: active ? C.ink : "transparent", color: active ? C.paper : C.ink,
                      border: `1px solid ${active ? C.ink : C.rule}` }}>
                    <I size={14} /> {f.label}
                  </button>
                );
              })}
            </div>

            {totalSelected === 0 ? (
              <div className="text-sm text-center py-6" style={{ color: C.inkSoft, fontStyle: "italic" }}>
                Выберите хотя бы одну позицию выше
              </div>
            ) : format === "text" ? (
              <div className="rounded-xl p-3 text-sm whitespace-pre-wrap"
                style={{ background: C.cream, border: `1px solid ${C.rule}`,
                  fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.6 }}>
                {textList}
              </div>
            ) : (
              <div className="rounded-xl p-4 shadow-sm"
                style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
                <div className="flex items-start justify-between mb-3 pb-2"
                  style={{ borderBottom: `2px solid ${C.ink}` }}>
                  <div>
                    <div className="text-xs uppercase tracking-widest"
                      style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>{companyName}</div>
                    <div className="text-lg mt-1" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
                      Заявка · {supplier.name}
                    </div>
                  </div>
                  <div className="text-xs" style={{ color: C.inkSoft }}>{today}</div>
                </div>
                {Object.entries(aggregatedByBranch).map(([bid, list]) => {
                  const branch = branches.find((b) => b.id === bid);
                  return (
                    <div key={bid} className="mb-4">
                      <div className="text-sm uppercase tracking-wider pb-1 mb-1"
                        style={{ borderBottom: `1px solid ${C.ink}`,
                          fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                        Филиал: {branch?.name}
                      </div>
                      <div className="text-xs mb-1" style={{ color: C.inkSoft }}>{branch?.address}</div>
                      <table className="w-full text-sm">
                        <tbody>
                          {list.map((i, idx) => (
                            <tr key={idx} style={{ borderTop: `1px solid ${C.ruleSoft}` }}>
                              <td className="py-1 pl-1" style={{ width: 24, color: C.inkSoft }}>{idx + 1}.</td>
                              <td className="py-1">{i.name}</td>
                              <td className="py-1 text-right"
                                style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                                {i.qty > 0 ? i.qty : <span style={{ color: C.brickDeep }}>?</span>}
                              </td>
                              <td className="py-1 text-right text-xs w-12"
                                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>{i.unit}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer with Hold-to-confirm */}
        <div className="flex-none px-5 py-3 flex items-center gap-2 border-t flex-wrap"
          style={{ background: C.paper, borderColor: C.rule }}>
          {format === "text" && totalSelected > 0 && (
            <button onClick={copyText} className="py-2.5 px-4 rounded-full text-sm font-semibold"
              style={{ border: `1px solid ${C.rule}` }}>
              Скопировать текст
            </button>
          )}
          <HoldButton label={hasInvalid
              ? `Заполните количество (${invalidLines.length})`
              : `Подтвердить — заказать ${totalSelected} позиций`}
            disabled={totalSelected === 0 || hasInvalid}
            onConfirm={() => onConfirm(buildSelectedKeys())}
            color={C.brick} />
        </div>
      </div>
    </div>
  );
}

// ============ Unified request modal ============
function RequestModal({ mode, request, currentUser, branches, catalog, suppliers, categories,
  mergeTargetFor, serverToday, onClose, onAddCatalog, onSaveDraft, onSend, onSaveEdit, onDeleteRequest }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isEdit = mode === "edit";
  const isDraftEdit = isEdit && request.status === "draft";

  const canChangeDept = canChangeDepartment(currentUser);
  const canChangeBr = canChangeBranch(currentUser);
  const allowedBranches = useMemo(() => {
    // Only active branches for new selection. If editing a request that was on an
    // archived branch, keep that branch in the list so the user can save the form.
    const active = branches.filter((b) => !b.archivedAt);
    const pool = (currentUser.role === "admin" || currentUser.role === "buyer")
      ? active
      : active.filter((b) => currentUser.branchIds.includes(b.id));
    if (isEdit && request) {
      const cur = branches.find((b) => b.id === request.branchId);
      if (cur && !pool.includes(cur)) return [...pool, cur];
    }
    return pool;
  }, [currentUser, branches, isEdit, request]);

  const initialDept = isEdit ? request.fromRole : (currentUser.department || defaultDepartmentFor(currentUser));
  const initialBranch = isEdit ? request.branchId : (currentUser.branchIds[0] || "b1");

  const [items, setItems] = useState(isEdit ? request.items.map((i) => ({ ...i })) : []);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(null);
  const [neededBy, setNeededBy] = useState(() => {
    if (isEdit) return new Date(request.neededBy).toISOString().slice(0, 10);
    const d = new Date(); d.setDate(d.getDate() + 2);
    return localDateStr(d);
  });
  const [urgent, setUrgent] = useState(isEdit ? request.urgency === "urgent" : false);
  const [notes, setNotes] = useState(isEdit ? request.notes || "" : "");
  const [targetBranchId, setTargetBranchId] = useState(initialBranch);
  const [targetRole, setTargetRole] = useState(initialDept);

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("кг");
  const [newSupplier, setNewSupplier] = useState("s1");
  const [newCategoryId, setNewCategoryId] = useState(() =>
    categories.find((c) => c.id === "cat-new")?.id || flatCatOptions(categories)[0]?.id || "");

  const catCounts = useMemo(() => subtreeProductCounts(categories, catalog), [categories, catalog]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = catalog;
    if (activeCategory) {
      const ids = subtreeIds(categories, activeCategory);
      list = list.filter((c) => ids.includes(c.categoryId));
    }
    if (q) list = list.filter((c) => c.name.toLowerCase().includes(q) ||
      catPathOf(categories, c.categoryId).toLowerCase().includes(q));
    return list;
  }, [query, activeCategory, catalog, categories]);
  const notInList = query.trim().length > 1 && filtered.length === 0;

  const addItem = (cat) => {
    if (items.find((i) => i.catId === cat.id)) return;
    setItems([...items, { catId: cat.id, name: cat.name, unit: cat.unit, qty: 0, supplierId: cat.supplierId, lineStatus: "pending" }]);
    setQuery("");
  };

  const buildPayload = () => {
    let fromName, fromUserId;
    if (isEdit) { fromName = request.fromName; fromUserId = request.fromUserId; }
    else if (currentUser.role === "admin" || currentUser.role === "buyer") {
      fromName = `${currentUser.name} (${ROLE_LABELS[currentUser.role].toLowerCase()})`;
      fromUserId = currentUser.id;
    } else { fromName = currentUser.name; fromUserId = currentUser.id; }
    return {
      id: isEdit ? request.id : undefined,
      branchId: targetBranchId, fromRole: targetRole, fromUserId, fromName,
      neededBy: new Date(neededBy).toISOString(),
      urgency: urgent ? "urgent" : "normal",
      notes: notes.trim(),
      items: items.map((i) => ({ ...i, qty: Number(i.qty) || 0 })),
    };
  };

  // «Нужно к» — только сегодня и позже. «Сегодня» берём с сервера (serverToday),
  // а не с часов устройства — перевод локальной даты назад ничего не даст.
  // Исключение: у уже отправленной заявки можно сохранить её исходную дату.
  const todayStr = serverToday || localDateStr();
  const originalDateStr = isEdit ? new Date(request.neededBy).toISOString().slice(0, 10) : null;
  const dateInPast = neededBy < todayStr &&
    !(isEdit && request.status === "active" && neededBy === originalDateStr);

  // Если на выбранные дату + филиал + отдел уже есть открытая заявка (закупщик
  // ещё не заказал ни одной позиции) — новые позиции добавятся в неё
  const mergeTarget = useMemo(() => {
    if (!mergeTargetFor) return null;
    if (isEdit && request.status === "active") return null; // редактирование активной — без слияния
    if (!neededBy) return null;
    return mergeTargetFor(targetBranchId, targetRole, neededBy, isEdit ? request.id : undefined);
  }, [mergeTargetFor, isEdit, request, targetBranchId, targetRole, neededBy]);

  const canSubmit = items.length > 0 && !dateInPast;
  const title = isEdit ? (isDraftEdit ? "Продолжить черновик" : `Редактировать ${request.code}`) : "Новая заявка";
  const showBranchPicker = canChangeBr && allowedBranches.length > 1;
  const showDeptPicker = canChangeDept;
  const showPickers = showBranchPicker || showDeptPicker;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ background: "rgba(28,25,21,0.45)", backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl overflow-hidden grid"
        style={{ background: C.paper, border: `1px solid ${C.rule}`,
          gridTemplateRows: "auto 1fr auto",
          maxHeight: "92dvh", height: "auto" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex-none px-5 py-4 flex items-center justify-between border-b"
          style={{ background: C.paper, borderColor: C.rule }}>
          <div>
            <div className="text-xs uppercase tracking-wider"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
              {isEdit ? `${request.code} · ${statusMeta[deriveRequestStatus(request)].label.toLowerCase()}` : "Создание заявки"}
            </div>
            <h3 className="text-xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>{title}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-black/5"><X size={18} /></button>
        </div>
        <div className="min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {!showPickers && (
            <div className="flex items-center gap-2 flex-wrap text-xs px-3 py-2 rounded-xl"
              style={{ background: C.ruleSoft, color: C.inkSoft }}>
              <Shield size={12} />
              <span>
                Отдел: <b style={{ color: C.ink }}>{DEPT_META[targetRole].label}</b>
                {" · "}Филиал: <b style={{ color: C.ink }}>
                  {branches.find((b) => b.id === targetBranchId)?.name}
                </b>
              </span>
            </div>
          )}
          {showPickers && (
            <div className="grid grid-cols-2 gap-3">
              {showBranchPicker ? (
                <div>
                  <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Филиал</div>
                  <select value={targetBranchId} onChange={(e) => setTargetBranchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm"
                    style={{ background: C.cream, border: `1px solid ${C.rule}` }}>
                    {allowedBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
              ) : (
                <div>
                  <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Филиал</div>
                  <div className="w-full px-3 py-2 rounded-xl text-sm"
                    style={{ background: C.ruleSoft, color: C.inkSoft, border: `1px solid ${C.rule}` }}>
                    {branches.find((b) => b.id === targetBranchId)?.name}
                  </div>
                </div>
              )}
              {showDeptPicker ? (
                <div>
                  <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Отдел</div>
                  <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm"
                    style={{ background: C.cream, border: `1px solid ${C.rule}` }}>
                    <option value="kitchen">Кухня</option>
                    <option value="bar">Бар</option>
                    <option value="hall">Зал</option>
                  </select>
                </div>
              ) : (
                <div>
                  <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Отдел</div>
                  <div className="w-full px-3 py-2 rounded-xl text-sm"
                    style={{ background: C.ruleSoft, color: C.inkSoft, border: `1px solid ${C.rule}` }}>
                    {DEPT_META[targetRole].label}
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="text-xs uppercase tracking-wider mb-2" style={{ color: C.inkSoft }}>Позиции</div>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: C.inkSoft }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Начните вводить: помидоры, мята, виски..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm"
                style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
            </div>
            <CategoryTreeChips categories={categories} counts={catCounts}
              activeId={activeCategory} onSelect={setActiveCategory} />
            {(query.length > 0 || activeCategory) && (
              <div className="mt-2 rounded-xl overflow-hidden max-h-60 overflow-y-auto"
                style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
                {filtered.map((c) => {
                  const already = items.find((i) => i.catId === c.id);
                  return (
                    <button key={c.id} onClick={() => addItem(c)} disabled={!!already}
                      className="w-full px-3 py-2 text-left text-sm flex items-center justify-between hover:bg-black/5"
                      style={{ borderBottom: `1px solid ${C.ruleSoft}`,
                        opacity: already ? 0.45 : 1, cursor: already ? "default" : "pointer" }}>
                      <span>
                        {c.name}{" "}
                        <span className="text-xs" style={{ color: C.inkSoft }}>
                          · {catPathOf(categories, c.categoryId)} · {c.unit}</span>
                      </span>
                      {already ? <Check size={14} style={{ color: C.sageDeep }} /> : <Plus size={14} style={{ color: C.brick }} />}
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="px-3 py-3 text-sm text-center" style={{ color: C.inkSoft }}>
                    По этому запросу ничего не найдено
                  </div>
                )}
                {notInList && !adding && (
                  <button onClick={() => { setAdding(true); setNewName(query); }}
                    className="w-full px-3 py-2 text-left text-sm flex items-center gap-2"
                    style={{ background: "#fff8e8", color: C.amberDeep }}>
                    <Plus size={14} /> Добавить «{query}» в справочник
                  </button>
                )}
              </div>
            )}
            {adding && (
              <div className="mt-3 p-3 rounded-xl flex flex-col gap-2"
                style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
                <div className="text-xs font-bold" style={{ color: C.amberDeep }}>Новая позиция в справочник</div>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Название"
                  className="px-3 py-2 rounded-lg text-sm"
                  style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
                <div className="flex gap-2">
                  <select value={newUnit} onChange={(e) => setNewUnit(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm w-20"
                    style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
                    {["кг","г","л","мл","шт","бут","уп","пуч","рул"].map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <select value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm flex-1"
                    style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <select value={newCategoryId} onChange={(e) => setNewCategoryId(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm flex-1"
                    style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
                    {flatCatOptions(categories).map((o) => (
                      <option key={o.id} value={o.id}>{o.depth ? `— ${o.label}` : o.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setAdding(false)} className="flex-1 py-1.5 rounded-full text-sm"
                    style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
                  <button onClick={async () => {
                    if (!newName.trim()) return;
                    const added = await onAddCatalog({ name: newName.trim(), unit: newUnit,
                      supplierId: newSupplier, categoryId: newCategoryId });
                    if (added) { addItem(added); setAdding(false); }
                  }} className="flex-1 py-1.5 rounded-full text-sm font-semibold"
                    style={{ background: C.amberDeep, color: "#fff" }}>
                    Добавить в справочник
                  </button>
                </div>
              </div>
            )}
            {items.length > 0 && (
              <div className="mt-3 flex flex-col gap-2">
                {items.map((it, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 rounded-xl"
                    style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate flex items-center gap-2">
                        {it.name}
                        {it.lineStatus && it.lineStatus !== "pending" && <LineStatusBadge status={it.lineStatus} item={it} />}
                      </div>
                      <div className="text-xs" style={{ color: C.inkSoft }}>
                        {suppliers.find((s) => s.id === it.supplierId)?.name}
                      </div>
                    </div>
                    <input type="number" value={it.qty}
                      onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                      disabled={it.lineStatus && it.lineStatus !== "pending"}
                      className="w-20 px-2 py-1 rounded-lg text-sm text-right"
                      style={{ background: "#fff", border: `1px solid ${C.rule}`,
                        fontFamily: "'JetBrains Mono', monospace",
                        opacity: (it.lineStatus && it.lineStatus !== "pending") ? 0.5 : 1 }} min="0" step="any" />
                    <span className="text-xs w-10"
                      style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>{it.unit}</span>
                    <button onClick={() => setItems(items.filter((_, j) => j !== i))}
                      disabled={it.lineStatus && it.lineStatus !== "pending"}
                      className="p-1 rounded-full hover:bg-black/5"
                      style={{ opacity: (it.lineStatus && it.lineStatus !== "pending") ? 0.3 : 1 }}>
                      <Trash2 size={14} style={{ color: C.brickDeep }} />
                    </button>
                  </div>
                ))}
                <div className="text-xs pl-2" style={{ color: C.inkSoft }}>
                  Количество можно оставить 0 — закупщик уточнит или проставит сам.
                  Уже заказанные позиции редактировать нельзя.
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Нужно к</div>
              <input type="date" value={neededBy} min={todayStr}
                onChange={(e) => setNeededBy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm"
                style={{ background: C.cream,
                  border: `1px solid ${dateInPast ? C.brick : C.rule}` }} />
              {dateInPast && (
                <div className="text-xs mt-1 flex items-center gap-1" style={{ color: C.brickDeep }}>
                  <AlertTriangle size={11} /> Нельзя заказать «на вчера» — выберите сегодня или позже
                </div>
              )}
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer px-3 py-2 rounded-xl w-full"
                style={{ background: urgent ? C.brick : C.cream, color: urgent ? "#fff" : C.ink,
                  border: `1px solid ${urgent ? C.brick : C.rule}` }}>
                <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="sr-only" />
                <AlertCircle size={14} />
                <span className="text-sm font-semibold">Срочно</span>
              </label>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Комментарий</div>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder="Например: на банкет в субботу" rows={2}
              className="w-full px-3 py-2 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${C.rule}`, resize: "vertical" }} />
          </div>

          {mergeTarget && (
            <div className="flex items-start gap-2 text-xs px-3 py-2.5 rounded-xl"
              style={{ background: "#fbefd3", color: C.amberDeep, border: `1px solid ${C.amber}` }}>
              <Link2 size={14} className="flex-none mt-0.5" />
              <span>
                На {fmtDate(neededBy)} по филиалу «{branches.find((b) => b.id === targetBranchId)?.name}»
                уже есть открытая заявка <b>{mergeTarget.code}</b> ({DEPT_META[targetRole].label.toLowerCase()}).
                При отправке позиции будут <b>добавлены в неё</b>, совпадающие — суммируются.
                Отдельный дубль не создаётся.
              </span>
            </div>
          )}
        </div>

        <div className="flex-none px-5 py-3 flex items-center gap-2 border-t flex-wrap"
          style={{ background: C.paper, borderColor: C.rule }}>
          <div className="flex-1 text-xs"
              style={{ color: C.inkSoft, minWidth: 100 }}>
            {items.length > 0 ? `${items.length} позиций` : "Добавьте хотя бы одну"}
          </div>
          {isEdit && !isDraftEdit && onDeleteRequest && (
            <button onClick={() => setConfirmingDelete(true)}
              className="px-3 py-2.5 rounded-full text-sm font-semibold flex items-center gap-1.5"
              style={{ border: `1px solid ${C.brickDeep}`, color: C.brickDeep, background: "transparent" }}>
              <Trash2 size={13} /> Удалить заявку
            </button>
          )}
          {isEdit && !isDraftEdit ? (
            <button onClick={() => onSaveEdit(buildPayload())} disabled={!canSubmit}
              className="px-5 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2"
              style={{ background: canSubmit ? C.ink : C.rule, color: "#fff", opacity: canSubmit ? 1 : 0.6 }}>
              <Check size={14} /> Сохранить
            </button>
          ) : (
            <>
              <button onClick={() => onSaveDraft(buildPayload())} disabled={!canSubmit}
                className="px-4 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2"
                style={{ background: "transparent", color: C.ink, border: `1px solid ${C.rule}`,
                  opacity: !canSubmit ? 0.5 : 1 }}>
                <FileEdit size={14} /> В черновик
              </button>
              <button onClick={() => onSend(buildPayload())} disabled={!canSubmit}
                className="px-5 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2"
                style={{ background: canSubmit ? C.brick : C.rule, color: "#fff", opacity: canSubmit ? 1 : 0.6 }}>
                <Send size={14} /> {mergeTarget ? `Добавить в ${mergeTarget.code}` : "Отправить"}
              </button>
            </>
          )}
        </div>
      </div>
      {confirmingDelete && (
        <ConfirmDialog
          title={`Удалить заявку ${request.code}?`}
          message="Заявка уйдёт в архив с пометкой «Удалена». Позиции из неё пропадут из списков на отправку. Это действие нельзя отменить."
          confirmLabel="Удалить заявку"
          onConfirm={() => { setConfirmingDelete(false); onDeleteRequest(request.id); }}
          onCancel={() => setConfirmingDelete(false)} />
      )}
    </div>
  );
}


// ============ Password reveal pill with click-to-copy ============
function CopyPasswordPill({ password, flash }) {
  const [copied, setCopied] = useState(false);
  const doCopy = async () => {
    const ok = await copyToClipboard(password);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      if (flash) flash("Пароль скопирован в буфер");
    } else if (flash) {
      flash("Не удалось скопировать — выделите и скопируйте вручную");
    }
  };
  return (
    <button onClick={doCopy}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg ml-auto select-all"
      style={{ background: "#fff", border: `1px solid ${C.amberDeep}`,
        cursor: "pointer", userSelect: "all" }}
      title="Нажмите, чтобы скопировать">
      <span className="text-base font-bold tabular-nums"
        style={{ color: C.amberDeep, fontFamily: "'JetBrains Mono', monospace" }}>
        {password}
      </span>
      <span className="px-1.5 py-0.5 rounded uppercase tracking-wider font-bold"
              style={{ background: copied ? C.sage : C.amberDeep, color: "#fff",
          fontFamily: "'JetBrains Mono', monospace", transition: "background 0.2s", fontSize: 11 }}>
        {copied ? "✓ скоп." : "копировать"}
      </span>
    </button>
  );
}

// ============ Team management view ============
function TeamView({ currentUser, users, branches,
  addUser, updateUser, removeUser, resetPassword,
  addBranch, archiveBranch, restoreBranch,
  companyName, updateCompanyName, requests, flash }) {

  const [editing, setEditing] = useState(null);
  const [pwdReveal, setPwdReveal] = useState(null); // { id, password }
  const [busyId, setBusyId] = useState(null);

  const team = useMemo(() => visibleTeamFor(currentUser, users), [currentUser, users]);
  const allowedRoles = useMemo(() => manageableRolesFor(currentUser), [currentUser]);

  // Group team members by department/role for display
  const groups = useMemo(() => {
    const out = {
      admin: { title: "Руководство", users: [] },
      buyer: { title: "Закупки", users: [] },
      kitchen: { title: "Кухня", users: [] },
      bar: { title: "Бар", users: [] },
      hall: { title: "Зал", users: [] },
    };
    team.forEach((u) => {
      if (u.role === "admin") out.admin.users.push(u);
      else if (u.role === "buyer") out.buyer.users.push(u);
      else if (u.department) out[u.department].users.push(u);
    });
    return out;
  }, [team]);

  const userIcon = (u) => {
    if (u.role === "admin") return Crown;
    if (u.role === "buyer") return ShoppingCart;
    if (u.department) return DEPT_META[u.department].icon;
    return Shield;
  };
  const userColor = (u) => {
    if (u.role === "admin") return C.gold;
    if (u.role === "buyer") return C.amberDeep;
    if (u.department) return DEPT_META[u.department].color;
    return C.ink;
  };
  const branchLabel = (u) => {
    if (u.branchIds.length === branches.length) return "все филиалы";
    return u.branchIds.map((id) => branches.find((b) => b.id === id)?.name).join(", ");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            {isTopAdmin(currentUser) ? "Администрирование" : "Управление командой"}
          </div>
          <h2 className="text-2xl flex items-center gap-2"
            style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
            <Shield size={22} style={{ color: C.amberDeep }} />
            {isTopAdmin(currentUser) ? "Сотрудники" : `Команда (${team.length - 1} чел.)`}
          </h2>
          <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
            {isTopAdmin(currentUser)
              ? "Полный доступ — добавление, удаление, смена ролей. Филиалы и название компании управляются на вкладке «Заведение»."
              : `Вы можете добавлять и удалять только сотрудников отдела «${DEPT_META[currentUser.department]?.label}» на ваших филиалах.`}
          </div>
        </div>
        <button onClick={() => setEditing("new")}
          className="px-4 py-2.5 rounded-full flex items-center gap-2 text-sm font-semibold shadow-sm"
          style={{ background: C.brick, color: "#fff" }}>
          <Plus size={16} /> Добавить сотрудника
        </button>
      </div>

      {/* Team list */}
      <section className="flex flex-col gap-4">
        {Object.entries(groups).map(([key, grp]) => {
          if (grp.users.length === 0) return null;
          return (
            <div key={key}>
              <h3 className="text-sm uppercase tracking-wider mb-2 flex items-center gap-2"
                style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                {grp.title}
                <span className="opacity-60">({grp.users.length})</span>
              </h3>
              <div className="flex flex-col gap-2">
                {grp.users.map((u) => {
                  const Icon = userIcon(u);
                  const isMe = u.id === currentUser.id;
                  const canEdit = canManageUser(currentUser, u);
                  const showPwd = pwdReveal?.id === u.id;
                  return (
                    <div key={u.id} className="rounded-2xl p-4 flex items-center gap-3 flex-wrap"
                      style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
                      <div className="p-2 rounded-full flex-none" style={{ background: userColor(u), color: "#fff" }}>
                        <Icon size={16} />
                      </div>
                      <div className="flex-1" style={{ minWidth: 200 }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base font-semibold"
                            style={{ fontFamily: "'Fraunces', serif" }}>
                            {u.name}
                          </span>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded-full"
              style={{ background: C.ink, color: C.paper, fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
                              ВЫ
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded-full uppercase"
              style={{ background: C.ruleSoft, color: C.inkSoft,
                              fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: 10 }}>
                            {ROLE_LABELS[u.role]}
                          </span>
                        </div>
                        <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                          @{u.login || "—"} · {branchLabel(u)}
                          {u.department && <> · {DEPT_META[u.department]?.label}</>}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex gap-1.5 flex-wrap">
                          <HoldChip label={busyId === u.id ? "..." : "Сбросить пароль"}
                            pressingLabel="Удерживайте, чтобы сбросить..."
                            onConfirm={async () => {
                              setBusyId(u.id);
                              const pwd = await resetPassword(u.id);
                              setBusyId(null);
                              if (!pwd) return;
                              setPwdReveal({ id: u.id, password: pwd });
                              setTimeout(() => setPwdReveal(null), 15000);
                            }} />
                          <button onClick={() => setEditing(u.id)}
                            className="p-1.5 rounded-full"
                            style={{ border: `1px solid ${C.rule}`, color: C.inkSoft }} title="Редактировать">
                            <Pencil size={13} />
                          </button>
                          <HoldChip label="Удалить" pressingLabel="Удерживайте..."
                            color={C.brickDeep} bg="transparent" textColor={C.brickDeep}
                            icon={Trash2}
                            onConfirm={() => removeUser(u.id)} />
                        </div>
                      )}
                      {showPwd && (
                        <div className="w-full mt-2 px-3 py-2 rounded-lg flex items-center gap-2 flex-wrap"
                          style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
                          <span className="text-xs uppercase tracking-wider"
                            style={{ color: C.amberDeep, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                            Новый пароль:
                          </span>
                          <CopyPasswordPill password={pwdReveal.password} flash={flash} />
                          <span className="w-full text-xs" style={{ color: C.amberDeep, opacity: 0.85 }}>
                            Пароль показывается один раз — скопируйте и передайте сотруднику. Окно скроется через 15 сек.
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {editing && (
        <UserFormModal
          mode={editing === "new" ? "create" : "edit"}
          currentUser={currentUser}
          editingUser={editing === "new" ? null : users.find((u) => u.id === editing)}
          allowedRoles={allowedRoles}
          allUsers={users}
          branches={branches}
          onClose={() => setEditing(null)}
          onCreate={async (payload) => {
            const result = await addUser(payload);
            if (!result) return;
            setEditing(null);
            // Показать пароль один раз, чтобы админ передал его сотруднику
            setPwdReveal({ id: result.user.id, password: result.password });
            setTimeout(() => setPwdReveal(null), 20000);
          }}
          onEdit={(id, patch) => { updateUser(id, patch); setEditing(null); }} />
      )}
    </div>
  );
}

function BranchForm({ branch, onSubmit, onCancel }) {
  const isEdit = !!branch;
  const [name, setName] = useState(branch?.name || "");
  const [address, setAddress] = useState(branch?.address || "");
  const valid = name.trim().length > 0; // адрес — необязательный
  return (
    <div className="rounded-xl p-3 mb-2 flex flex-col gap-2"
      style={{ background: C.cream, border: `1px solid ${C.amber}` }}>
      <div className="text-xs font-bold" style={{ color: C.amberDeep }}>
        {isEdit ? `Редактирование: ${branch.name}` : "Новый филиал"}
      </div>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название (например «на Победе»)"
        autoFocus={isEdit}
        className="px-3 py-2 rounded-lg text-sm"
        style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
      <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Адрес (необязательно)"
        className="px-3 py-2 rounded-lg text-sm"
        style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-1.5 rounded-full text-sm"
          style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
        <button onClick={() => { if (valid) onSubmit({ name: name.trim(), address: address.trim() }); }}
          disabled={!valid}
          className="flex-1 py-1.5 rounded-full text-sm font-semibold"
          style={{ background: valid ? C.amberDeep : C.rule, color: "#fff",
            opacity: valid ? 1 : 0.5 }}>
          {isEdit ? "Сохранить" : "Создать филиал"}
        </button>
      </div>
    </div>
  );
}

// ============ User create/edit modal ============
function UserFormModal({ mode, currentUser, editingUser, allowedRoles, allUsers, branches,
  onClose, onCreate, onEdit }) {
  const isEdit = mode === "edit";
  const isMaster = isMasterRole(currentUser.role);

  const [name, setName] = useState(editingUser?.name || "");
  const [login, setLogin] = useState(editingUser?.login || "");
  // For master roles, only allowed role is 'staff' and dept is fixed.
  const [role, setRole] = useState(editingUser?.role || (isMaster ? "staff" : allowedRoles[0]));
  const [department, setDepartment] = useState(
    editingUser?.department || (isMaster ? currentUser.department : "kitchen"));
  const [branchIds, setBranchIds] = useState(
    editingUser?.branchIds ||
    (isMaster ? [currentUser.branchIds[0]] : (branches[0] ? [branches[0].id] : [])));

  // Allowed branches a master role can pick — only their own
  const allowedBranches = (() => {
    const active = branches.filter((b) => !b.archivedAt);
    return isMaster ? active.filter((b) => currentUser.branchIds.includes(b.id)) : active;
  })();

  const toggleBranch = (bid) => {
    setBranchIds((bs) => bs.includes(bid) ? bs.filter((x) => x !== bid) : [...bs, bid]);
  };

  // Department field is only relevant for staff/master roles, not for admin/buyer
  const showDepartment = role === "staff" || isMasterRole(role);
  // For master roles in role select, auto-pin department
  useEffect(() => {
    if (role === "admin" || role === "buyer") setDepartment(null);
    else if (isMasterRole(role)) {
      // department already set in state; chef must be kitchen, etc.
      if (role === "chef") setDepartment("kitchen");
      else if (role === "head_barista") setDepartment("bar");
      else if (role === "hall_admin") setDepartment("hall");
    }
  }, [role]);

  const loginTaken = useMemo(() => {
    if (!login.trim()) return false;
    return allUsers.some((u) => u.login === login.trim() && u.id !== editingUser?.id);
  }, [login, allUsers, editingUser]);

  const valid = name.trim().length >= 2 && login.trim().length >= 2 && !loginTaken && branchIds.length > 0;

  const submit = () => {
    if (!valid) return;
    const payload = {
      name: name.trim(), login: login.trim(), role,
      department: (role === "staff" || isMasterRole(role)) ? department : null,
      branchIds,
    };
    if (isEdit) onEdit(editingUser.id, payload);
    else onCreate(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{ background: "rgba(28,25,21,0.45)", backdropFilter: "blur(4px)" }} onClick={onClose}>
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden grid"
        style={{ background: C.paper, border: `1px solid ${C.rule}`,
          gridTemplateRows: "auto 1fr auto",
          maxHeight: "92dvh", height: "auto" }} onClick={(e) => e.stopPropagation()}>

        <div className="flex-none px-5 py-4 flex items-center justify-between border-b"
          style={{ background: C.paper, borderColor: C.rule }}>
          <div>
            <div className="text-xs uppercase tracking-wider"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
              {isEdit ? "Редактирование сотрудника" : "Новый сотрудник"}
            </div>
            <h3 className="text-xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
              {isEdit ? editingUser.name : "Создать аккаунт"}
            </h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-black/5"><X size={18} /></button>
        </div>

        <div className="min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>ФИО</div>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Например: Айбек Кадыров"
              className="w-full px-3 py-2.5 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>
              Логин для входа
            </div>
            <input value={login} onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s+/g, ""))}
              placeholder="например: aibek" disabled={isEdit}
              className="w-full px-3 py-2.5 rounded-xl text-sm"
              style={{ background: isEdit ? C.ruleSoft : C.cream, opacity: isEdit ? 0.7 : 1,
                border: `1px solid ${loginTaken ? C.brick : C.rule}` }} />
            {isEdit && (
              <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                Логин изменить нельзя — по нему сотрудник входит в систему
              </div>
            )}
            {loginTaken && (
              <div className="text-xs mt-1" style={{ color: C.brickDeep }}>
                Этот логин уже занят
              </div>
            )}
          </div>

          {/* Role selector — only top admin sees full list */}
          {isTopAdmin(currentUser) ? (
            <div>
              <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Роль</div>
              <select value={role} onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm"
                style={{ background: C.cream, border: `1px solid ${C.rule}` }}>
                {allowedRoles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
              <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
                {role === "admin" && "Полный доступ ко всему. Назначайте только тем, кому нужно администрирование системы."}
                {role === "chef" && "Управляет кухней по нескольким филиалам, может создавать поваров."}
                {role === "head_barista" && "Управляет баром по нескольким филиалам, может создавать барменов."}
                {role === "hall_admin" && "Управляет залом по нескольким филиалам, может создавать официантов."}
                {role === "buyer" && "Видит и работает со всеми заявками, формирует заказы поставщикам."}
                {role === "staff" && "Сотрудник одного отдела на одном филиале — создаёт заявки от своего имени."}
              </div>
            </div>
          ) : (
            <div className="text-xs px-3 py-2 rounded-xl flex items-center gap-2"
              style={{ background: C.ruleSoft, color: C.inkSoft }}>
              <Shield size={12} />
              <span>Роль: <b style={{ color: C.ink }}>{ROLE_LABELS[role]}</b> · отдел{" "}
                <b style={{ color: C.ink }}>{DEPT_META[department]?.label}</b></span>
            </div>
          )}

          {/* Department selector — only when role is 'staff' AND admin is creating */}
          {isTopAdmin(currentUser) && role === "staff" && (
            <div>
              <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Отдел</div>
              <select value={department} onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-sm"
                style={{ background: C.cream, border: `1px solid ${C.rule}` }}>
                <option value="kitchen">Кухня</option>
                <option value="bar">Бар</option>
                <option value="hall">Зал</option>
              </select>
            </div>
          )}

          {/* Branch picker */}
          <div>
            <div className="text-xs uppercase tracking-wider mb-2" style={{ color: C.inkSoft }}>
              Привязка к филиалам
              {role === "staff" && <span style={{ opacity: 0.7 }}> · обычно один филиал</span>}
            </div>
            <div className="flex flex-col gap-1.5">
              {allowedBranches.map((b) => {
                const checked = branchIds.includes(b.id);
                return (
                  <label key={b.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl cursor-pointer"
                    style={{ background: checked ? "#e0ebd8" : C.cream,
                      border: `1px solid ${checked ? C.sage : C.rule}` }}>
                    <input type="checkbox" checked={checked} onChange={() => toggleBranch(b.id)}
                      className="w-4 h-4 flex-none" style={{ accentColor: C.sage }} />
                    <MapPin size={13} style={{ color: C.inkSoft }} />
                    <span className="text-sm font-semibold flex-1">{b.name}</span>
                    <span className="text-xs" style={{ color: C.inkSoft }}>{b.address}</span>
                  </label>
                );
              })}
            </div>
            {branchIds.length === 0 && (
              <div className="text-xs mt-1" style={{ color: C.brickDeep }}>
                Выберите хотя бы один филиал
              </div>
            )}
          </div>

          {!isEdit && (
            <div className="rounded-xl p-3 flex items-start gap-2"
              style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
              <Shield size={14} className="flex-none mt-0.5" style={{ color: C.amberDeep }} />
              <div className="text-xs" style={{ color: C.amberDeep }}>
                Пароль будет сгенерирован автоматически и показан после создания.
                Передайте его сотруднику — при первом входе он сможет сменить его на свой.
              </div>
            </div>
          )}
        </div>

        <div className="flex-none px-5 py-3 flex items-center gap-2 border-t flex-wrap"
          style={{ background: C.paper, borderColor: C.rule }}>
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-full text-sm font-semibold"
            style={{ border: `1px solid ${C.rule}`, background: "transparent" }}>
            Отмена
          </button>
          <button onClick={submit} disabled={!valid}
            className="flex-1 px-5 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 justify-center"
            style={{ background: valid ? C.brick : C.rule, color: "#fff", opacity: valid ? 1 : 0.5 }}>
            <Check size={14} /> {isEdit ? "Сохранить" : "Создать сотрудника"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============ Profile view ============
function ProfileView({ currentUser, branches, changeOwnPassword }) {
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const valid = oldPwd.length > 0 && newPwd.length >= 6 && newPwd === confirmPwd;
  const mismatch = newPwd.length > 0 && confirmPwd.length > 0 && newPwd !== confirmPwd;

  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const ok = await changeOwnPassword(oldPwd, newPwd);
    setSaving(false);
    if (ok) { setOldPwd(""); setNewPwd(""); setConfirmPwd(""); }
  };

  const Icon = currentUser.role === "admin" ? Crown :
    currentUser.role === "buyer" ? ShoppingCart :
    currentUser.department ? DEPT_META[currentUser.department].icon : Shield;
  const color = currentUser.role === "admin" ? C.gold :
    currentUser.role === "buyer" ? C.amberDeep :
    currentUser.department ? DEPT_META[currentUser.department].color : C.ink;
  const branchLabel = currentUser.branchIds.length === branches.length ? "все филиалы"
    : currentUser.branchIds.map((id) => branches.find((b) => b.id === id)?.name).join(", ");

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <div className="text-xs uppercase tracking-wider"
          style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
          Личный кабинет
        </div>
        <h2 className="text-2xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
          Мой профиль
        </h2>
      </div>

      <section className="rounded-2xl p-5 flex items-center gap-4 flex-wrap"
        style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
        <div className="p-4 rounded-full" style={{ background: color, color: "#fff" }}>
          <Icon size={28} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xl" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
            {currentUser.name}
          </div>
          <div className="text-sm mt-0.5" style={{ color: C.inkSoft }}>
            {ROLE_LABELS[currentUser.role]}
            {currentUser.department && ` · ${DEPT_META[currentUser.department].label}`}
          </div>
          <div className="text-xs mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1"
            style={{ color: C.inkSoft }}>
            <div><span className="font-semibold">Логин:</span> @{currentUser.login || "—"}</div>
            <div><span className="font-semibold">Филиалы:</span> {branchLabel}</div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl p-5"
        style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
        <div className="mb-3">
          <div className="text-sm uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
            Сменить пароль
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>
            Введите текущий пароль и новый — минимум 6 символов
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Текущий пароль</div>
            <input type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)}
              placeholder="••••••••" autoComplete="current-password"
              className="w-full px-3 py-2.5 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Новый пароль</div>
            <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)}
              placeholder="минимум 6 символов" autoComplete="new-password"
              className="w-full px-3 py-2.5 rounded-xl text-sm"
              style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider mb-1" style={{ color: C.inkSoft }}>Повторите новый</div>
            <input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)}
              placeholder="введите ещё раз" autoComplete="new-password"
              className="w-full px-3 py-2.5 rounded-xl text-sm"
              style={{ background: C.cream,
                border: `1px solid ${mismatch ? C.brick : C.rule}` }} />
            {mismatch && (
              <div className="text-xs mt-1" style={{ color: C.brickDeep }}>Пароли не совпадают</div>
            )}
          </div>
          <button onClick={submit} disabled={!valid}
            className="w-full py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 justify-center"
            style={{ background: valid ? C.brick : C.rule, color: "#fff", opacity: valid ? 1 : 0.5 }}>
            <Check size={14} /> Сменить пароль
          </button>
        </div>
      </section>
    </div>
  );
}


// ============ Company profile section (admin only) ============
function CompanyProfileSection({ companyName, updateCompanyName }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(companyName);
  useEffect(() => { setDraft(companyName); }, [companyName]);

  return (
    <section className="rounded-2xl p-5"
      style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
        <div>
          <div className="text-sm uppercase tracking-wider"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
            Профиль компании
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>
            Название отображается на странице входа и в шапке системы
          </div>
        </div>
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)}
            placeholder="Название компании"
            className="w-full px-3 py-2.5 rounded-xl text-sm"
            style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
          <div className="flex gap-2">
            <button onClick={() => { setDraft(companyName); setEditing(false); }}
              className="flex-1 py-2 rounded-full text-sm"
              style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
            <button onClick={() => {
              if (draft.trim() && draft.trim() !== companyName) updateCompanyName(draft);
              setEditing(false);
            }}
              disabled={!draft.trim() || draft.trim() === companyName}
              className="flex-1 py-2 rounded-full text-sm font-semibold"
              style={{
                background: (!draft.trim() || draft.trim() === companyName) ? C.rule : C.brick,
                color: "#fff",
                opacity: (!draft.trim() || draft.trim() === companyName) ? 0.5 : 1,
              }}>
              Сохранить
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl flex-wrap"
          style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
          <div className="flex-1 min-w-0">
            <div className="text-base" style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
              {companyName}
            </div>
          </div>
          <button onClick={() => setEditing(true)}
            className="text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5"
            style={{ background: C.ruleSoft, color: C.ink }}>
            <Pencil size={12} /> Изменить
          </button>
        </div>
      )}
    </section>
  );
}


// ============ Venue management view (top admin only) ============
function VenueView({ currentUser, branches, requests, companyName, updateCompanyName,
  addBranch, updateBranch, archiveBranch, restoreBranch, users, flash }) {
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [editingBranchId, setEditingBranchId] = useState(null);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="text-xs uppercase tracking-wider"
          style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
          Управление заведением
        </div>
        <h2 className="text-2xl flex items-center gap-2"
          style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
          <Crown size={22} style={{ color: C.gold }} />
          Заведение
        </h2>
        <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
          Название компании, список филиалов, архивация. Доступно только администратору.
        </div>
      </div>

      <CompanyProfileSection companyName={companyName} updateCompanyName={updateCompanyName} />

      <section className="rounded-2xl p-5"
        style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div>
            <div className="text-sm uppercase tracking-wider"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
              Филиалы
            </div>
            <div className="text-xs mt-0.5" style={{ color: C.inkSoft }}>
              {branches.filter((b) => !b.archivedAt).length} активных ·
              архив отвяжет филиал от сотрудников и заблокирует новые заявки
            </div>
          </div>
          <button onClick={() => { setShowBranchForm(!showBranchForm); setEditingBranchId(null); }}
            className="text-xs px-3 py-1.5 rounded-full font-semibold flex items-center gap-1"
            style={{ background: showBranchForm ? C.ink : C.ruleSoft, color: showBranchForm ? C.paper : C.ink }}>
            <Plus size={12} /> {showBranchForm ? "Отмена" : "Новый филиал"}
          </button>
        </div>
        {showBranchForm && (
          <BranchForm onSubmit={(b) => { addBranch(b); setShowBranchForm(false); }}
            onCancel={() => setShowBranchForm(false)} />
        )}
        <div className="flex flex-col gap-2 mt-3">
          {branches.filter((b) => !b.archivedAt).map((b) => {
            const blocking = requests.filter((r) =>
              r.branchId === b.id && r.status === "active" &&
              deriveRequestStatus(r) !== "closed" && deriveRequestStatus(r) !== "cancelled"
            ).length;
            const usersOnBranch = users.filter((u) => u.branchIds.includes(b.id));
            const canArchive = blocking === 0;
            if (editingBranchId === b.id) {
              return (
                <BranchForm key={b.id} branch={b}
                  onSubmit={(patch) => { updateBranch(b.id, patch); setEditingBranchId(null); }}
                  onCancel={() => setEditingBranchId(null)} />
              );
            }
            return (
              <div key={b.id}
                className="flex items-center gap-3 p-3 rounded-xl flex-wrap"
                style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
                <MapPin size={14} style={{ color: C.inkSoft }} />
                <div className="flex-1" style={{ minWidth: 150 }}>
                  <div className="text-sm font-semibold">{b.name}</div>
                  <div className="text-xs truncate" style={{ color: C.inkSoft }}>
                    {[b.address, `${usersOnBranch.length} сотрудников`].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <button onClick={() => { setEditingBranchId(b.id); setShowBranchForm(false); }}
                  className="p-2 rounded-full hover:bg-black/5" title="Редактировать">
                  <Pencil size={14} style={{ color: C.inkSoft }} />
                </button>
                {!canArchive ? (
                  <div className="text-xs px-2 py-1 rounded-full flex items-center gap-1"
                    style={{ background: "#fbe8df", color: C.brickDeep }}>
                    <AlertCircle size={11} /> {blocking} незакрытых заявок
                  </div>
                ) : (
                  <HoldChip label="Архивировать" pressingLabel="Удерживайте..."
                    color={C.brickDeep} bg="transparent" textColor={C.brickDeep}
                    icon={Trash2} onConfirm={() => archiveBranch(b.id)} />
                )}
              </div>
            );
          })}
          {branches.filter((b) => !b.archivedAt).length === 0 && (
            <div className="rounded-xl p-6 text-center text-sm"
              style={{ background: C.cream, border: `1px dashed ${C.rule}`, color: C.inkSoft,
                fontFamily: "'Fraunces', serif", fontStyle: "italic" }}>
              Нет активных филиалов. Создайте первый.
            </div>
          )}
        </div>

        {branches.some((b) => b.archivedAt) && (
          <details className="mt-4">
            <summary className="text-xs cursor-pointer flex items-center gap-2"
              style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
              <FileEdit size={11} />
              Архив филиалов ({branches.filter((b) => b.archivedAt).length})
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              {branches.filter((b) => b.archivedAt).map((b) => (
                <div key={b.id}
                  className="flex items-center gap-3 p-3 rounded-xl flex-wrap"
                  style={{ background: C.ruleSoft, border: `1px dashed ${C.rule}` }}>
                  <MapPin size={14} style={{ color: C.inkSoft, opacity: 0.5 }} />
                  <div className="flex-1"
              style={{ opacity: 0.6, minWidth: 150 }}>
                    <div className="text-sm font-semibold">{b.name}</div>
                    <div className="text-xs truncate" style={{ color: C.inkSoft }}>
                      {[b.address, `в архиве с ${fmtDate(b.archivedAt)}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <button onClick={() => restoreBranch(b.id)}
                    className="text-xs px-3 py-1.5 rounded-full font-semibold"
                    style={{ background: C.sage, color: "#fff" }}>
                    Восстановить
                  </button>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>
    </div>
  );
}

// ============ Catalog & suppliers management (admin/buyer) ============
const UNIT_OPTIONS = ["кг", "г", "л", "мл", "шт", "бут", "уп", "пуч", "рул"];
const CHANNEL_META = {
  telegram: { label: "Telegram", icon: MessageCircle },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  email: { label: "E-mail", icon: FileText },
};

function CatalogView({ catalog, suppliers, requests, categories,
  addCatalogItem, updateCatalogItem, removeCatalogItem,
  addCategory, updateCategory, removeCategory,
  bulkAssignPrimary, bulkAssignBackup, bulkAssignCategory,
  addSupplier, updateSupplier, removeSupplier, flash }) {
  const [tab, setTab] = useState("products"); // 'products' | 'categories' | 'suppliers'
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(null); // categoryId
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  // Масс-селект товаров
  const [selected, setSelected] = useState(() => new Set());

  const catCounts = useMemo(() => subtreeProductCounts(categories, catalog), [categories, catalog]);
  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = catalog;
    if (activeCategory) {
      const ids = subtreeIds(categories, activeCategory);
      list = list.filter((c) => ids.includes(c.categoryId));
    }
    if (q) list = list.filter((c) => c.name.toLowerCase().includes(q) ||
      catPathOf(categories, c.categoryId).toLowerCase().includes(q));
    return list;
  }, [catalog, query, activeCategory, categories]);

  // Позиция «занята», если она есть в открытых строках активных заявок
  const productInUse = (id) => requests.some((r) => r.status === "active" &&
    r.items.some((it) => it.catId === id &&
      !["received", "partial", "missing", "returned", "cancelled"].includes(it.lineStatus)));

  const toggleSelect = (id) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const visibleIds = filteredProducts.map((p) => p.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const toggleAllVisible = () => setSelected((s) => {
    const n = new Set(s);
    if (allVisibleSelected) visibleIds.forEach((id) => n.delete(id));
    else visibleIds.forEach((id) => n.add(id));
    return n;
  });
  const clearSelection = () => setSelected(new Set());
  const selectedIds = [...selected].filter((id) => catalog.some((p) => p.id === id));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="text-xs uppercase tracking-wider"
          style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
          Справочник компании
        </div>
        <h2 className="text-2xl flex items-center gap-2"
          style={{ fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
          <Package size={22} style={{ color: C.brick }} />
          Каталог, категории и поставщики
        </h2>
        <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
          Товары, древо категорий, основные и резервные поставщики.
          Позиции из открытых заявок и непустые категории удалить нельзя.
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <ToggleChip label={`Товары (${catalog.length})`} active={tab === "products"}
          onClick={() => setTab("products")} />
        <ToggleChip label={`Категории (${categories.length})`} active={tab === "categories"}
          onClick={() => setTab("categories")} />
        <ToggleChip label={`Поставщики (${suppliers.length})`} active={tab === "suppliers"}
          onClick={() => setTab("suppliers")} />
      </div>

      {tab === "products" && (
        <section className="rounded-2xl p-5 flex flex-col gap-3"
          style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="relative flex-1" style={{ minWidth: 200 }}>
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: C.inkSoft }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по названию или категории..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm"
                style={{ background: C.cream, border: `1px solid ${C.rule}` }} />
            </div>
            <button onClick={() => { setShowProductForm(!showProductForm); setEditingProductId(null); }}
              className="text-xs px-3 py-2 rounded-full font-semibold flex items-center gap-1"
              style={{ background: showProductForm ? C.ink : C.brick, color: "#fff" }}>
              <Plus size={12} /> {showProductForm ? "Отмена" : "Новый товар"}
            </button>
          </div>

          <CategoryTreeChips categories={categories} counts={catCounts}
            activeId={activeCategory} onSelect={setActiveCategory} totalCount={catalog.length} />

          {showProductForm && (
            <ProductForm suppliers={suppliers} categories={categories}
              onQuickAddCategory={addCategory}
              onCancel={() => setShowProductForm(false)}
              onSubmit={(p) => {
                addCatalogItem(p);
                flash(`«${p.name}» добавлена в каталог`);
                setShowProductForm(false);
              }} />
          )}

          {/* --- Масс-селект: панель действий --- */}
          <div className="flex items-center gap-2 flex-wrap text-xs" style={{ color: C.inkSoft }}>
            <button onClick={toggleAllVisible}
              className="px-3 py-1.5 rounded-full font-semibold flex items-center gap-1.5"
              style={{ background: allVisibleSelected ? C.ink : "transparent",
                color: allVisibleSelected ? C.paper : C.ink, border: `1px solid ${allVisibleSelected ? C.ink : C.rule}` }}>
              {allVisibleSelected ? <CheckSquare size={12} /> : <Square size={12} />}
              {allVisibleSelected ? "Снять с видимых" : `Выбрать все по фильтру (${visibleIds.length})`}
            </button>
            {selectedIds.length > 0 && (
              <>
                <span className="font-bold" style={{ color: C.ink }}>Выбрано: {selectedIds.length}</span>
                <button onClick={clearSelection} className="underline hover:no-underline">снять выделение</button>
              </>
            )}
          </div>

          {selectedIds.length > 0 && (
            <BulkActionBar suppliers={suppliers} categories={categories}
              count={selectedIds.length}
              onAssignPrimary={(sid) => { bulkAssignPrimary(selectedIds, sid); }}
              onAssignBackup={(sid) => { bulkAssignBackup(selectedIds, sid); }}
              onAssignCategory={(cid) => { bulkAssignCategory(selectedIds, cid); }} />
          )}

          <div className="flex flex-col gap-2">
            {filteredProducts.map((p) => {
              const sup = suppliers.find((s) => s.id === p.supplierId);
              const backup = p.backupSupplierId ? suppliers.find((s) => s.id === p.backupSupplierId) : null;
              const busy = productInUse(p.id);
              const isSel = selected.has(p.id);
              if (editingProductId === p.id) {
                return (
                  <ProductForm key={p.id} product={p} suppliers={suppliers} categories={categories}
                    onQuickAddCategory={addCategory}
                    onCancel={() => setEditingProductId(null)}
                    onSubmit={(patch) => { updateCatalogItem(p.id, patch); setEditingProductId(null); }} />
                );
              }
              return (
                <div key={p.id} className="flex items-center gap-3 p-3 rounded-xl flex-wrap"
                  style={{ background: isSel ? "#e0ebd8" : C.cream,
                    border: `1px solid ${isSel ? C.sage : C.ruleSoft}` }}>
                  <input type="checkbox" checked={isSel} onChange={() => toggleSelect(p.id)}
                    className="w-4 h-4 flex-none cursor-pointer" style={{ accentColor: C.sage }} />
                  <div className="flex-1" style={{ minWidth: 180 }}>
                    <div className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                      {p.name}
                      <span className="text-xs font-normal px-1.5 py-0.5 rounded uppercase tracking-wider"
                        style={{ background: C.ruleSoft, color: C.inkSoft,
                          fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
                        {catPathOf(categories, p.categoryId)} · {p.unit}
                      </span>
                      {busy && (
                        <span className="text-xs font-normal px-1.5 py-0.5 rounded-full"
                          style={{ background: "#fbefd3", color: C.amberDeep, fontSize: 10 }}>
                          в открытых заявках
                        </span>
                      )}
                    </div>
                    <div className="text-xs mt-0.5 flex items-center gap-2 flex-wrap" style={{ color: C.inkSoft }}>
                      <span className="flex items-center gap-1">
                        <Truck size={11} /> {sup?.name || <span style={{ color: C.brickDeep }}>поставщик не задан</span>}
                      </span>
                      {backup ? (
                        <span className="flex items-center gap-1" style={{ color: C.amberDeep }}>
                          <LifeBuoy size={11} /> резерв: {backup.name}
                        </span>
                      ) : (
                        <span style={{ opacity: 0.6 }}>· без резервного</span>
                      )}
                    </div>
                  </div>
                  <button onClick={() => { setEditingProductId(p.id); setShowProductForm(false); }}
                    className="p-2 rounded-full hover:bg-black/5" title="Редактировать">
                    <Pencil size={14} style={{ color: C.inkSoft }} />
                  </button>
                  {busy ? (
                    <div className="text-xs px-2 py-1 rounded-full flex items-center gap-1"
                      style={{ background: "#fbe8df", color: C.brickDeep }}>
                      <AlertCircle size={11} /> нельзя удалить
                    </div>
                  ) : (
                    <HoldChip label="Удалить" pressingLabel="Удерживайте..."
                      color={C.brickDeep} bg="transparent" textColor={C.brickDeep}
                      icon={Trash2} onConfirm={() => removeCatalogItem(p.id)} />
                  )}
                </div>
              );
            })}
            {filteredProducts.length === 0 && (
              <EmptyState text="Ничего не найдено. Измените поиск или добавьте новый товар." />
            )}
          </div>
        </section>
      )}

      {tab === "categories" && (
        <CategoryManager categories={categories} catalog={catalog} counts={catCounts}
          addCategory={addCategory} updateCategory={updateCategory} removeCategory={removeCategory} />
      )}

      {tab === "suppliers" && (
        <section className="rounded-2xl p-5 flex flex-col gap-3"
          style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="text-xs" style={{ color: C.inkSoft }}>
              Удалить поставщика можно только если к нему не привязан ни один товар как к основному.
            </div>
            <button onClick={() => { setShowSupplierForm(!showSupplierForm); setEditingSupplierId(null); }}
              className="text-xs px-3 py-2 rounded-full font-semibold flex items-center gap-1"
              style={{ background: showSupplierForm ? C.ink : C.brick, color: "#fff" }}>
              <Plus size={12} /> {showSupplierForm ? "Отмена" : "Новый поставщик"}
            </button>
          </div>

          {showSupplierForm && (
            <SupplierForm onCancel={() => setShowSupplierForm(false)}
              onSubmit={(s) => { addSupplier(s); setShowSupplierForm(false); }} />
          )}

          <div className="flex flex-col gap-3">
            {suppliers.map((s) => (
              editingSupplierId === s.id ? (
                <SupplierForm key={s.id} supplier={s}
                  onCancel={() => setEditingSupplierId(null)}
                  onSubmit={(patch) => { updateSupplier(s.id, patch); setEditingSupplierId(null); }} />
              ) : (
                <SupplierCard key={s.id} supplier={s} catalog={catalog} categories={categories}
                  onEdit={() => { setEditingSupplierId(s.id); setShowSupplierForm(false); }}
                  onRemove={() => removeSupplier(s.id)}
                  onAttachPrimaryBulk={(ids) => bulkAssignPrimary(ids, s.id)}
                  onAttachBackupBulk={(ids) => bulkAssignBackup(ids, s.id)}
                  onDetachBackup={(catId) => updateCatalogItem(catId, { backupSupplierId: null })}
                  onDetachBackupAll={(ids) => bulkAssignBackup(ids, null)} />
              )
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// --- Древовидные чипсы категорий: корни, при выборе корня — ряд подкатегорий ---
function CategoryTreeChips({ categories, counts, activeId, onSelect, totalCount }) {
  const roots = rootCats(categories).filter((r) => (counts.get(r.id) || 0) > 0);
  const active = activeId ? catById(categories, activeId) : null;
  const activeRootId = active ? (active.parentId || active.id) : null;
  const kids = activeRootId
    ? childrenOf(categories, activeRootId).filter((k) => (counts.get(k.id) || 0) > 0)
    : [];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <Tag size={11} style={{ color: C.inkSoft }} />
        <ToggleChip label={totalCount !== undefined ? `Все (${totalCount})` : "Все"}
          active={!activeId} onClick={() => onSelect(null)} />
        {roots.map((r) => (
          <ToggleChip key={r.id}
            label={`${r.name} (${counts.get(r.id) || 0})`}
            active={activeRootId === r.id}
            onClick={() => onSelect(activeRootId === r.id && !active?.parentId ? null : r.id)} />
        ))}
      </div>
      {kids.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pl-5">
          <CornerDownRight size={11} style={{ color: C.inkSoft }} />
          {kids.map((k) => (
            <ToggleChip key={k.id}
              label={`${k.name} (${counts.get(k.id) || 0})`}
              active={activeId === k.id}
              onClick={() => onSelect(activeId === k.id ? activeRootId : k.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

// --- Панель массовых действий над выбранными товарами ---
function BulkActionBar({ suppliers, categories, count,
  onAssignPrimary, onAssignBackup, onAssignCategory }) {
  const [primaryId, setPrimaryId] = useState("");
  const [backupId, setBackupId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  return (
    <div className="rounded-xl p-3 flex flex-col gap-2"
      style={{ background: "#e8efe2", border: `1.5px solid ${C.sage}` }}>
      <div className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
        style={{ color: C.sageDeep, fontFamily: "'JetBrains Mono', monospace" }}>
        <CheckSquare size={12} /> Массовые действия · {count} товаров
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="flex gap-1.5">
          <select value={primaryId} onChange={(e) => setPrimaryId(e.target.value)}
            className="px-2 py-1.5 rounded-lg text-xs flex-1 min-w-0"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            <option value="">Основной поставщик...</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button disabled={!primaryId}
            onClick={() => { onAssignPrimary(primaryId); setPrimaryId(""); }}
            className="text-xs px-2.5 py-1.5 rounded-full font-semibold flex-none"
            style={{ background: primaryId ? C.sage : C.rule, color: "#fff", opacity: primaryId ? 1 : 0.6 }}>
            OK
          </button>
        </div>
        <div className="flex gap-1.5">
          <select value={backupId} onChange={(e) => setBackupId(e.target.value)}
            className="px-2 py-1.5 rounded-lg text-xs flex-1 min-w-0"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            <option value="">Резервный поставщик...</option>
            <option value="__none__">— убрать резервного —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button disabled={!backupId}
            onClick={() => { onAssignBackup(backupId === "__none__" ? null : backupId); setBackupId(""); }}
            className="text-xs px-2.5 py-1.5 rounded-full font-semibold flex-none"
            style={{ background: backupId ? C.amberDeep : C.rule, color: "#fff", opacity: backupId ? 1 : 0.6 }}>
            OK
          </button>
        </div>
        <div className="flex gap-1.5">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}
            className="px-2 py-1.5 rounded-lg text-xs flex-1 min-w-0"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            <option value="">Перенести в категорию...</option>
            {flatCatOptions(categories).map((o) => (
              <option key={o.id} value={o.id}>{o.depth ? `— ${o.label}` : o.label}</option>
            ))}
          </select>
          <button disabled={!categoryId}
            onClick={() => { onAssignCategory(categoryId); setCategoryId(""); }}
            className="text-xs px-2.5 py-1.5 rounded-full font-semibold flex-none"
            style={{ background: categoryId ? C.slate : C.rule, color: "#fff", opacity: categoryId ? 1 : 0.6 }}>
            OK
          </button>
        </div>
      </div>
      <div className="text-xs" style={{ color: C.sageDeep, opacity: 0.85 }}>
        Если новый основной совпадает с текущим резервным — резерв снимется автоматически.
        Резерв не назначается там, где он совпал бы с основным (такие товары будут пропущены).
      </div>
    </div>
  );
}

function CategoryRow({ cat, depth, categories, counts, directCount,
  addingChildTo, setAddingChildTo, childName, setChildName,
  editingId, setEditingId, editName, setEditName, editParent, setEditParent,
  startEdit, submitEdit, addCategory, removeCategory }) {
  const kids = childrenOf(categories, cat.id);
  const direct = directCount(cat.id);
  const total = counts.get(cat.id) || 0;
    const deletable = kids.length === 0 && direct === 0;
    const isEditing = editingId === cat.id;
    const canHaveKids = !cat.parentId;
    return (
      <>
        <div className="flex items-center gap-2 p-2.5 rounded-xl flex-wrap"
          style={{ background: depth ? C.paper : C.cream,
            border: `1px solid ${C.ruleSoft}`, marginLeft: depth ? 28 : 0 }}>
          {depth > 0 && <CornerDownRight size={13} className="flex-none" style={{ color: C.inkSoft }} />}
          {depth === 0 && <FolderTree size={14} className="flex-none" style={{ color: C.brick }} />}
          {isEditing ? (
            <div className="flex-1 flex items-center gap-2 flex-wrap" style={{ minWidth: 220 }}>
              <input value={editName} onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") submitEdit(); if (e.key === "Escape") setEditingId(null); }}
                autoFocus className="px-2 py-1 rounded-lg text-sm flex-1" style={{ minWidth: 120,
                  background: "#fff", border: `1.5px solid ${C.brick}` }} />
              {kids.length === 0 && (
                <select value={editParent} onChange={(e) => setEditParent(e.target.value)}
                  className="px-2 py-1 rounded-lg text-xs"
                  style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
                  <option value="">— корневая —</option>
                  {rootCats(categories).filter((r) => r.id !== cat.id).map((r) => (
                    <option key={r.id} value={r.id}>внутри «{r.name}»</option>
                  ))}
                </select>
              )}
              <button onClick={submitEdit} className="text-xs px-3 py-1 rounded-full font-semibold"
                style={{ background: C.sage, color: "#fff" }}>Сохранить</button>
              <button onClick={() => setEditingId(null)} className="text-xs px-3 py-1 rounded-full"
                style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
            </div>
          ) : (
            <>
              <div className="flex-1" style={{ minWidth: 140 }}>
                <span className="text-sm font-semibold">{cat.name}</span>
                <span className="text-xs ml-2" style={{ color: C.inkSoft }}>
                  {total === 0 ? "пусто" : `${total} товаров`}
                  {kids.length > 0 && direct > 0 && ` (${direct} напрямую)`}
                  {kids.length > 0 && ` · ${kids.length} подкатегорий`}
                </span>
              </div>
              {canHaveKids && (
                <button onClick={() => { setAddingChildTo(addingChildTo === cat.id ? null : cat.id); setChildName(""); setEditingId(null); }}
                  className="text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1"
                  style={{ background: addingChildTo === cat.id ? C.ink : C.ruleSoft,
                    color: addingChildTo === cat.id ? C.paper : C.ink }}>
                  <Plus size={11} /> подкатегория
                </button>
              )}
              <button onClick={() => startEdit(cat)} className="p-1.5 rounded-full hover:bg-black/5"
                title="Переименовать / перенести">
                <Pencil size={13} style={{ color: C.inkSoft }} />
              </button>
              {deletable ? (
                <HoldChip label="Удалить" pressingLabel="Удерживайте..."
                  color={C.brickDeep} bg="transparent" textColor={C.brickDeep}
                  icon={Trash2} onConfirm={() => removeCategory(cat.id)} />
              ) : (
                <span className="text-xs px-2 py-1 rounded-full flex items-center gap-1"
                  style={{ background: "#fbe8df", color: C.brickDeep }}
                  title="Сначала перенесите товары и подкатегории">
                  <AlertCircle size={11} />
                  {kids.length > 0 ? "есть подкатегории" : "есть товары"}
                </span>
              )}
            </>
          )}
        </div>
        {addingChildTo === cat.id && (
          <div className="flex items-center gap-2 p-2 rounded-xl" style={{ marginLeft: 28,
            background: "#fff8e8", border: `1px solid ${C.amber}` }}>
            <CornerDownRight size={13} style={{ color: C.amberDeep }} />
            <input value={childName} onChange={(e) => setChildName(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter" && childName.trim()) {
                  if (await addCategory({ name: childName, parentId: cat.id })) { setChildName(""); setAddingChildTo(null); }
                }
                if (e.key === "Escape") setAddingChildTo(null);
              }}
              autoFocus placeholder={`Новая подкатегория в «${cat.name}»...`}
              className="px-2 py-1.5 rounded-lg text-sm flex-1"
              style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
            <button disabled={!childName.trim()}
              onClick={async () => { if (await addCategory({ name: childName, parentId: cat.id })) { setChildName(""); setAddingChildTo(null); } }}
              className="text-xs px-3 py-1.5 rounded-full font-semibold"
              style={{ background: childName.trim() ? C.amberDeep : C.rule, color: "#fff",
                opacity: childName.trim() ? 1 : 0.6 }}>
              Создать
            </button>
          </div>
        )}
        {kids.map((k) => <CategoryRow key={k.id} cat={k} depth={depth + 1}
          categories={categories} counts={counts} directCount={directCount}
          addingChildTo={addingChildTo} setAddingChildTo={setAddingChildTo}
          childName={childName} setChildName={setChildName}
          editingId={editingId} setEditingId={setEditingId}
          editName={editName} setEditName={setEditName}
          editParent={editParent} setEditParent={setEditParent}
          startEdit={startEdit} submitEdit={submitEdit}
          addCategory={addCategory} removeCategory={removeCategory} />)}
      </>
    );
}

// --- Управление категориями: древо, создание, переименование, удаление ---
function CategoryManager({ categories, catalog, counts, addCategory, updateCategory, removeCategory }) {
  const [newRootName, setNewRootName] = useState("");
  const [addingChildTo, setAddingChildTo] = useState(null); // parentId
  const [childName, setChildName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editParent, setEditParent] = useState("");

  const startEdit = (cat) => {
    setEditingId(cat.id); setEditName(cat.name); setEditParent(cat.parentId || "");
    setAddingChildTo(null);
  };
  const submitEdit = () => {
    if (!editName.trim()) return;
    updateCategory(editingId, { name: editName, parentId: editParent || null });
    setEditingId(null);
  };
  const directCount = (id) => catalog.filter((p) => p.categoryId === id).length;

  return (
    <section className="rounded-2xl p-5 flex flex-col gap-3"
      style={{ background: C.paper, border: `1px solid ${C.rule}` }}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="text-xs" style={{ color: C.inkSoft }}>
          Древо категорий: корневые и подкатегории (2 уровня). Товары можно вешать на любой уровень.
          Удаление доступно только для пустых категорий без подкатегорий.
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap p-3 rounded-xl"
        style={{ background: C.cream, border: `1px dashed ${C.rule}` }}>
        <FolderTree size={14} style={{ color: C.brick }} />
        <input value={newRootName} onChange={(e) => setNewRootName(e.target.value)}
          onKeyDown={async (e) => {
            if (e.key === "Enter" && newRootName.trim()) {
              if (await addCategory({ name: newRootName, parentId: null })) setNewRootName("");
            }
          }}
          placeholder="Новая корневая категория..."
          className="px-3 py-2 rounded-lg text-sm flex-1" style={{ minWidth: 180,
            background: "#fff", border: `1px solid ${C.rule}` }} />
        <button disabled={!newRootName.trim()}
          onClick={async () => { if (await addCategory({ name: newRootName, parentId: null })) setNewRootName(""); }}
          className="text-xs px-3 py-2 rounded-full font-semibold flex items-center gap-1"
          style={{ background: newRootName.trim() ? C.brick : C.rule, color: "#fff",
            opacity: newRootName.trim() ? 1 : 0.6 }}>
          <Plus size={12} /> Создать
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        {rootCats(categories).map((r) => <CategoryRow key={r.id} cat={r} depth={0}
          categories={categories} counts={counts} directCount={directCount}
          addingChildTo={addingChildTo} setAddingChildTo={setAddingChildTo}
          childName={childName} setChildName={setChildName}
          editingId={editingId} setEditingId={setEditingId}
          editName={editName} setEditName={setEditName}
          editParent={editParent} setEditParent={setEditParent}
          startEdit={startEdit} submitEdit={submitEdit}
          addCategory={addCategory} removeCategory={removeCategory} />)}
        {categories.length === 0 && <EmptyState text="Категорий пока нет — создайте первую." />}
      </div>
    </section>
  );
}

// --- Product create/edit form ---
function ProductForm({ product, suppliers, categories, onQuickAddCategory, onSubmit, onCancel }) {
  const isEdit = !!product;
  const [name, setName] = useState(product?.name || "");
  const [unit, setUnit] = useState(product?.unit || "кг");
  const [categoryId, setCategoryId] = useState(product?.categoryId || flatCatOptions(categories)[0]?.id || "");
  const [supplierId, setSupplierId] = useState(product?.supplierId || suppliers[0]?.id || "");
  const [backupSupplierId, setBackupSupplierId] = useState(product?.backupSupplierId || "");
  // Быстрое создание категории прямо из формы товара
  const [creatingCat, setCreatingCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [catParent, setCatParent] = useState("");

  const sameSupplier = backupSupplierId && backupSupplierId === supplierId;
  const valid = name.trim().length > 0 && categoryId && supplierId && !sameSupplier;

  const quickCreateCat = async () => {
    if (!catName.trim()) return;
    const created = await onQuickAddCategory({ name: catName, parentId: catParent || null });
    if (created) {
      setCategoryId(created.id);
      setCreatingCat(false); setCatName(""); setCatParent("");
    }
  };

  return (
    <div className="p-4 rounded-xl flex flex-col gap-3"
      style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
      <div className="text-xs font-bold uppercase tracking-wider"
        style={{ color: C.amberDeep, fontFamily: "'JetBrains Mono', monospace" }}>
        {isEdit ? `Редактирование: ${product.name}` : "Новый товар"}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название"
          className="px-3 py-2 rounded-lg text-sm"
          style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
        <div className="flex gap-2">
          <select value={unit} onChange={(e) => setUnit(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm w-20"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <select value={categoryId}
            onChange={(e) => {
              if (e.target.value === "__new__") { setCreatingCat(true); return; }
              setCategoryId(e.target.value);
            }}
            className="px-3 py-2 rounded-lg text-sm flex-1"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            {flatCatOptions(categories).map((o) => (
              <option key={o.id} value={o.id}>{o.depth ? `— ${o.label}` : o.label}</option>
            ))}
            <option value="__new__">+ Создать новую категорию…</option>
          </select>
        </div>
      </div>
      {creatingCat && (
        <div className="flex items-center gap-2 flex-wrap p-2 rounded-lg"
          style={{ background: "#fff", border: `1px dashed ${C.amber}` }}>
          <input value={catName} onChange={(e) => setCatName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") quickCreateCat(); }}
            autoFocus placeholder="Название категории"
            className="px-2 py-1.5 rounded-lg text-sm flex-1" style={{ minWidth: 140,
              background: C.cream, border: `1px solid ${C.rule}` }} />
          <select value={catParent} onChange={(e) => setCatParent(e.target.value)}
            className="px-2 py-1.5 rounded-lg text-xs"
            style={{ background: C.cream, border: `1px solid ${C.rule}` }}>
            <option value="">— корневая —</option>
            {rootCats(categories).map((r) => <option key={r.id} value={r.id}>внутри «{r.name}»</option>)}
          </select>
          <button disabled={!catName.trim()} onClick={quickCreateCat}
            className="text-xs px-3 py-1.5 rounded-full font-semibold"
            style={{ background: catName.trim() ? C.amberDeep : C.rule, color: "#fff",
              opacity: catName.trim() ? 1 : 0.6 }}>Создать</button>
          <button onClick={() => setCreatingCat(false)} className="text-xs px-3 py-1.5 rounded-full"
            style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <div className="text-xs mb-1 flex items-center gap-1" style={{ color: C.inkSoft }}>
            <Truck size={11} /> Основной поставщик
          </div>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <div className="text-xs mb-1 flex items-center gap-1" style={{ color: C.inkSoft }}>
            <LifeBuoy size={11} /> Резервный поставщик
          </div>
          <select value={backupSupplierId} onChange={(e) => setBackupSupplierId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm"
            style={{ background: "#fff", border: `1px solid ${sameSupplier ? C.brick : C.rule}` }}>
            <option value="">— без резервного —</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {sameSupplier && (
            <div className="text-xs mt-1" style={{ color: C.brickDeep }}>
              Резервный не может совпадать с основным
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-full text-sm"
          style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
        <button disabled={!valid}
          onClick={() => onSubmit({ name: name.trim(), unit, categoryId,
            supplierId, backupSupplierId: backupSupplierId || null })}
          className="flex-1 py-2 rounded-full text-sm font-semibold"
          style={{ background: valid ? C.amberDeep : C.rule, color: "#fff", opacity: valid ? 1 : 0.6 }}>
          {isEdit ? "Сохранить" : "Добавить товар"}
        </button>
      </div>
    </div>
  );
}

// --- Supplier create/edit form ---
function SupplierForm({ supplier, onSubmit, onCancel }) {
  const isEdit = !!supplier;
  const [name, setName] = useState(supplier?.name || "");
  const [scope, setScope] = useState(supplier?.scope || "");
  const [channel, setChannel] = useState(supplier?.channel || "whatsapp");
  const [contact, setContact] = useState(supplier?.contact || "");
  const valid = name.trim().length > 0 && contact.trim().length > 0;

  return (
    <div className="p-4 rounded-xl flex flex-col gap-3"
      style={{ background: "#fff8e8", border: `1px solid ${C.amber}` }}>
      <div className="text-xs font-bold uppercase tracking-wider"
        style={{ color: C.amberDeep, fontFamily: "'JetBrains Mono', monospace" }}>
        {isEdit ? `Редактирование: ${supplier.name}` : "Новый поставщик"}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название"
          className="px-3 py-2 rounded-lg text-sm"
          style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
        <input value={scope} onChange={(e) => setScope(e.target.value)}
          placeholder="Чем занимается (овощи, мясо...)"
          className="px-3 py-2 rounded-lg text-sm"
          style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select value={channel} onChange={(e) => setChannel(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm"
          style={{ background: "#fff", border: `1px solid ${C.rule}` }}>
          {Object.entries(CHANNEL_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
        </select>
        <input value={contact} onChange={(e) => setContact(e.target.value)}
          placeholder="Контакт: @ник, телефон или e-mail"
          className="px-3 py-2 rounded-lg text-sm"
          style={{ background: "#fff", border: `1px solid ${C.rule}`,
            fontFamily: "'JetBrains Mono', monospace" }} />
      </div>
      <div className="flex gap-2">
        <button onClick={onCancel} className="flex-1 py-2 rounded-full text-sm"
          style={{ border: `1px solid ${C.rule}` }}>Отмена</button>
        <button disabled={!valid}
          onClick={() => onSubmit({ name: name.trim(), scope: scope.trim(), channel, contact: contact.trim() })}
          className="flex-1 py-2 rounded-full text-sm font-semibold"
          style={{ background: valid ? C.amberDeep : C.rule, color: "#fff", opacity: valid ? 1 : 0.6 }}>
          {isEdit ? "Сохранить" : "Добавить поставщика"}
        </button>
      </div>
    </div>
  );
}

// --- Мульти-выбор товаров для привязки (чеклист с поиском) ---
function ProductPickList({ products, categories, emptyText, actionLabel, actionColor, onApply }) {
  const [sel, setSel] = useState(() => new Set());
  const [q, setQ] = useState("");
  const filtered = products.filter((p) =>
    !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) ||
    catPathOf(categories, p.categoryId).toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (id) => setSel((s) => {
    const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n;
  });
  const validSel = [...sel].filter((id) => products.some((p) => p.id === id));
  const allFiltered = filtered.length > 0 && filtered.every((p) => sel.has(p.id));
  if (products.length === 0) {
    return <div className="text-xs" style={{ color: C.inkSoft, fontStyle: "italic" }}>{emptyText}</div>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск товара..."
          className="px-2 py-1.5 rounded-lg text-xs flex-1"
          style={{ background: "#fff", border: `1px solid ${C.rule}` }} />
        <button onClick={() => setSel((s) => {
            const n = new Set(s);
            if (allFiltered) filtered.forEach((p) => n.delete(p.id));
            else filtered.forEach((p) => n.add(p.id));
            return n;
          })}
          className="text-xs px-2.5 py-1.5 rounded-full font-semibold"
          style={{ background: C.ruleSoft, color: C.ink }}>
          {allFiltered ? "Снять все" : "Все"}
        </button>
      </div>
      <div className="rounded-lg overflow-y-auto flex flex-col"
        style={{ maxHeight: 160, background: "#fff", border: `1px solid ${C.rule}` }}>
        {filtered.map((p) => (
          <label key={p.id} className="flex items-center gap-2 px-2 py-1.5 text-xs cursor-pointer hover:bg-black/5"
            style={{ borderBottom: `1px dashed ${C.ruleSoft}` }}>
            <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)}
              className="w-3.5 h-3.5 flex-none" style={{ accentColor: actionColor }} />
            <span className="flex-1">{p.name}</span>
            <span style={{ color: C.inkSoft, fontSize: 10 }}>{catPathOf(categories, p.categoryId)}</span>
          </label>
        ))}
        {filtered.length === 0 && (
          <div className="px-2 py-2 text-xs text-center" style={{ color: C.inkSoft }}>ничего не найдено</div>
        )}
      </div>
      <button disabled={validSel.length === 0}
        onClick={() => { onApply(validSel); setSel(new Set()); }}
        className="text-xs px-3 py-1.5 rounded-full font-semibold self-start"
        style={{ background: validSel.length ? actionColor : C.rule, color: "#fff",
          opacity: validSel.length ? 1 : 0.6 }}>
        {actionLabel} {validSel.length > 0 && `(${validSel.length})`}
      </button>
    </div>
  );
}

// --- Supplier card with linked products (масс-привязка) ---
function SupplierCard({ supplier, catalog, categories, onEdit, onRemove,
  onAttachPrimaryBulk, onAttachBackupBulk, onDetachBackup, onDetachBackupAll }) {
  const primaryProducts = catalog.filter((c) => c.supplierId === supplier.id);
  const backupProducts = catalog.filter((c) => c.backupSupplierId === supplier.id);
  const Ch = CHANNEL_META[supplier.channel]?.icon || MessageCircle;
  const canRemove = primaryProducts.length === 0;

  // Что ещё можно привязать
  const attachablePrimary = catalog.filter((c) => c.supplierId !== supplier.id);
  const attachableBackup = catalog.filter((c) =>
    c.supplierId !== supplier.id && c.backupSupplierId !== supplier.id);

  return (
    <div className="rounded-xl overflow-hidden"
      style={{ background: C.cream, border: `1px solid ${C.ruleSoft}` }}>
      <div className="p-3 flex items-center gap-3 flex-wrap">
        <div className="flex-1" style={{ minWidth: 180 }}>
          <div className="text-sm font-semibold" style={{ fontFamily: "'Fraunces', serif" }}>
            {supplier.name}
          </div>
          <div className="text-xs flex items-center gap-1 flex-wrap mt-0.5"
            style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace" }}>
            <Ch size={11} /> {supplier.contact}
            {supplier.scope && <span> · {supplier.scope}</span>}
          </div>
          <div className="text-xs mt-1" style={{ color: C.inkSoft }}>
            {primaryProducts.length} товаров как основной
            {backupProducts.length > 0 && ` · ${backupProducts.length} как резервный`}
          </div>
        </div>
        <button onClick={onEdit} className="p-2 rounded-full hover:bg-black/5" title="Редактировать">
          <Pencil size={14} style={{ color: C.inkSoft }} />
        </button>
        {canRemove ? (
          <HoldChip label="Удалить" pressingLabel="Удерживайте..."
            color={C.brickDeep} bg="transparent" textColor={C.brickDeep}
            icon={Trash2} onConfirm={onRemove} />
        ) : (
          <div className="text-xs px-2 py-1 rounded-full flex items-center gap-1"
            style={{ background: "#fbe8df", color: C.brickDeep }}>
            <AlertCircle size={11} /> {primaryProducts.length} товаров привязано
          </div>
        )}
      </div>

      <details>
        <summary className="px-3 pb-2 text-xs cursor-pointer flex items-center gap-1"
          style={{ color: C.inkSoft, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
          <Link2 size={11} /> Привязки товаров
        </summary>
        <div className="px-3 pb-3 flex flex-col gap-4" style={{ borderTop: `1px dashed ${C.ruleSoft}` }}>
          <div className="pt-2">
            <div className="text-xs mb-1 flex items-center gap-1" style={{ color: C.inkSoft }}>
              <Truck size={11} /> Основной поставщик для:
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {primaryProducts.map((p) => (
                <span key={p.id} className="text-xs px-2 py-1 rounded-full"
                  style={{ background: C.paper, border: `1px solid ${C.rule}` }}
                  title="Отвязать = перевести товар к другому поставщику (галочками ниже в карточке нужного поставщика или массово во вкладке «Товары»)">
                  {p.name}
                </span>
              ))}
              {primaryProducts.length === 0 && (
                <span className="text-xs" style={{ color: C.inkSoft, fontStyle: "italic" }}>нет товаров</span>
              )}
            </div>
            <div className="text-xs mb-1" style={{ color: C.inkSoft, opacity: 0.8 }}>
              Перевести к этому поставщику как к основному (выберите несколько):
            </div>
            <ProductPickList products={attachablePrimary} categories={categories}
              emptyText="все товары уже у этого поставщика"
              actionLabel="Привязать выбранные" actionColor={C.sage}
              onApply={(ids) => onAttachPrimaryBulk(ids)} />
          </div>

          <div>
            <div className="text-xs mb-1 flex items-center justify-between gap-2 flex-wrap">
              <span className="flex items-center gap-1" style={{ color: C.amberDeep }}>
                <LifeBuoy size={11} /> Резервный поставщик для:
              </span>
              {backupProducts.length > 1 && (
                <button onClick={() => onDetachBackupAll(backupProducts.map((p) => p.id))}
                  className="underline hover:no-underline" style={{ color: C.brickDeep }}>
                  снять резерв со всех ({backupProducts.length})
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {backupProducts.map((p) => (
                <span key={p.id} className="text-xs pl-2 pr-1 py-1 rounded-full inline-flex items-center gap-1"
                  style={{ background: "#fbefd3", border: `1px solid ${C.amber}`, color: C.amberDeep }}>
                  {p.name}
                  <button onClick={() => onDetachBackup(p.id)} title="Отвязать резерв"
                    className="p-0.5 rounded-full hover:bg-black/10">
                    <X size={10} />
                  </button>
                </span>
              ))}
              {backupProducts.length === 0 && (
                <span className="text-xs" style={{ color: C.inkSoft, fontStyle: "italic" }}>нет товаров</span>
              )}
            </div>
            <div className="text-xs mb-1" style={{ color: C.inkSoft, opacity: 0.8 }}>
              Назначить резервным для (товары, где он основной, не показываются):
            </div>
            <ProductPickList products={attachableBackup} categories={categories}
              emptyText="нечего назначать — везде уже основной или резервный"
              actionLabel="Назначить резервным" actionColor={C.amberDeep}
              onApply={(ids) => onAttachBackupBulk(ids)} />
          </div>
        </div>
      </details>
    </div>
  );
}

export {
  TopBar, ViewTab, ProductionView, BuyerView, CatalogView, TeamView, VenueView,
  ProfileView, RequestModal, EmptyState, ToggleChip,
};
