// Filter for the Transaksi list. Dates are not part of it: it runs on the period being viewed,
// or on all time when scope is "all". A saved filter stores exactly this shape.

export type TxnKind = "" | "expense" | "income" | "transfer";

export interface TxnFilter {
  q: string;
  account_id: string | null;
  category_id: string | null;
  kind: TxnKind;
  tag_ids: string[];
  exclude_tag_ids: string[];
  scope: "period" | "all";
}

export interface SavedFilter {
  id: string;
  name: string;
  params: TxnFilter;
}

export interface TxnTotals {
  count: number;
  in: number;
  out: number;
}

export const emptyFilter: TxnFilter = {
  q: "", account_id: null, category_id: null, kind: "", tag_ids: [], exclude_tag_ids: [], scope: "period",
};

/** True when nothing narrows the list (scope alone does not count: "all time, no filter" is just the whole ledger). */
export function isEmptyFilter(f: TxnFilter): boolean {
  return !f.q.trim() && !f.account_id && !f.category_id && !f.kind && f.tag_ids.length === 0 && f.exclude_tag_ids.length === 0;
}

/** How many conditions are set, for the badge on the filter button. Search text is shown in its own box. */
export function conditionCount(f: TxnFilter): number {
  return (f.account_id ? 1 : 0) + (f.category_id ? 1 : 0) + (f.kind ? 1 : 0) + f.tag_ids.length + f.exclude_tag_ids.length
    + (f.scope === "all" ? 1 : 0);
}

export type TagState = "off" | "with" | "without";

export function tagState(f: TxnFilter, id: string): TagState {
  if (f.tag_ids.includes(id)) return "with";
  if (f.exclude_tag_ids.includes(id)) return "without";
  return "off";
}

/** One tap cycles a tag: off, then "with this tag", then "without this tag", then off again. */
export function cycleTag(f: TxnFilter, id: string): TxnFilter {
  const tag_ids = f.tag_ids.filter((x) => x !== id);
  const exclude_tag_ids = f.exclude_tag_ids.filter((x) => x !== id);
  const s = tagState(f, id);
  if (s === "off") tag_ids.push(id);
  else if (s === "with") exclude_tag_ids.push(id);
  return { ...f, tag_ids, exclude_tag_ids };
}

/** Query string for /finance/transactions. Tag lists are sorted so the cache key does not depend on tap order. */
export function filterQuery(f: TxnFilter, period: string | undefined): URLSearchParams {
  const qs = new URLSearchParams();
  if (f.scope !== "all" && period) qs.set("period", period);
  const q = f.q.trim();
  if (q) qs.set("q", q);
  if (f.account_id) qs.set("account", f.account_id);
  if (f.category_id) qs.set("category", f.category_id);
  if (f.kind) qs.set("kind", f.kind);
  if (f.tag_ids.length) qs.set("tags", [...f.tag_ids].sort().join(","));
  if (f.exclude_tag_ids.length) qs.set("exclude_tags", [...f.exclude_tag_ids].sort().join(","));
  return qs;
}

export function sameFilter(a: TxnFilter, b: TxnFilter): boolean {
  return filterQuery(a, "p").toString() === filterQuery(b, "p").toString() && a.scope === b.scope;
}

/** A saved filter from the server, with any missing field filled in. */
export function normalize(p: Partial<TxnFilter> | null | undefined): TxnFilter {
  return {
    ...emptyFilter, ...p,
    q: p?.q ?? "",
    tag_ids: p?.tag_ids ?? [],
    exclude_tag_ids: p?.exclude_tag_ids ?? [],
    scope: p?.scope === "all" ? "all" : "period",
  };
}
