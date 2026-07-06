// Загрузка всех данных приложения из Supabase + realtime-обновления.
// Мапперы приводят snake_case строк БД к форме, которую ожидают компоненты (из макета).
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient.js";

const mapBranch = (r) => ({ id: r.id, name: r.name, address: r.address, archivedAt: r.archived_at });
const mapCategory = (r) => ({ id: r.id, name: r.name, parentId: r.parent_id });
const mapSupplier = (r) => ({ id: r.id, name: r.name, scope: r.scope || "", channel: r.channel, contact: r.contact });
const mapProduct = (r) => ({
  id: r.id, name: r.name, unit: r.unit, categoryId: r.category_id,
  supplierId: r.supplier_id, backupSupplierId: r.backup_supplier_id,
});
const mapProfile = (r) => ({
  id: r.id, name: r.name, login: r.login, role: r.role,
  department: r.department, branchIds: r.branch_ids || [],
});
const mapItem = (r) => ({
  id: r.id, catId: r.product_id, name: r.name, unit: r.unit,
  qty: Number(r.qty) || 0, supplierId: r.supplier_id,
  lineStatus: r.line_status, poId: r.po_id,
  qtyReceived: r.qty_received == null ? null : Number(r.qty_received),
});
const mapRequest = (r) => ({
  id: r.id, code: `№${r.code_num}`, branchId: r.branch_id,
  fromRole: r.from_role, fromUserId: r.from_user, fromName: r.from_name,
  createdAt: r.created_at, neededBy: r.needed_by, urgency: r.urgency,
  status: r.status, notes: r.notes || "", receivingNote: r.receiving_note || "",
  items: (r.items || []).map(mapItem),
});

export function useAppData(session) {
  const [data, setData] = useState({
    branches: [], categories: [], suppliers: [], catalog: [],
    users: [], requests: [], pos: [], companyName: "Supply Desk",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const userId = session?.user?.id;

  const refetch = useCallback(async () => {
    if (!userId) return;
    try {
      const [branches, categories, suppliers, products, profiles, requests, pos, settings] =
        await Promise.all([
          supabase.from("branches").select("*").order("created_at"),
          supabase.from("categories").select("*").order("name"),
          supabase.from("suppliers").select("*").order("name"),
          supabase.from("products").select("*").order("name"),
          supabase.from("profiles").select("*").order("name"),
          supabase.from("requests").select("*, items:request_items(*)").order("code_num", { ascending: false }),
          supabase.from("purchase_orders").select("*").order("created_at", { ascending: false }),
          supabase.from("app_settings").select("*").eq("id", 1).maybeSingle(),
        ]);
      const firstError = [branches, categories, suppliers, products, profiles, requests, pos, settings]
        .map((r) => r.error).find(Boolean);
      if (firstError) throw firstError;

      const mappedRequests = (requests.data || []).map(mapRequest);
      // itemRefs заказа собираем из строк заявок (request_items.po_id)
      const mappedPOs = (pos.data || []).map((po) => ({
        id: po.id, codeNum: po.code_num, supplierId: po.supplier_id,
        createdAt: po.created_at, createdBy: po.created_by,
        branchIds: po.branch_ids || [],
        itemRefs: mappedRequests.flatMap((r) =>
          r.items.filter((it) => it.poId === po.id).map((it) => ({ reqId: r.id, catId: it.catId }))),
      }));

      setData({
        branches: (branches.data || []).map(mapBranch),
        categories: (categories.data || []).map(mapCategory),
        suppliers: (suppliers.data || []).map(mapSupplier),
        catalog: (products.data || []).map(mapProduct),
        users: (profiles.data || []).map(mapProfile),
        requests: mappedRequests,
        pos: mappedPOs,
        companyName: settings.data?.company_name || "Supply Desk",
      });
      setError(null);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("refetch failed", e);
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { setLoading(true); refetch(); }, [refetch]);

  // Realtime: любое изменение в наших таблицах → дебаунс-перезагрузка
  const debounceRef = useRef(null);
  useEffect(() => {
    if (!session) return undefined;
    const channel = supabase
      .channel("app-data")
      .on("postgres_changes", { event: "*", schema: "public" }, () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(refetch, 350);
      })
      .subscribe();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [session, refetch]);

  return { ...data, loading, error, refetch, mapProduct };
}

export { mapProduct, mapCategory };
