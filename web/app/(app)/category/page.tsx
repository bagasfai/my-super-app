"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Category } from "@/lib/types";
import { api, ApiError } from "@/lib/api";
import { keys, useAllCategories } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { Badge } from "@/components/CategoryBadge";
import { ChevronLeft, ChevronRight, Plus } from "@/components/Icons";
import { CategorySheet } from "@/components/CategorySheets";
import { Loading, SkelCards, SkelRows } from "@/components/Skeleton";
import { useT } from "@/lib/i18n";

type Kind = "expense" | "income";
type SheetState = null | { edit: Category } | { add: true; parentId?: string };


export default function CategoryPage() {
  const t = useT();
  const qc = useQueryClient();
  const q = useAllCategories();
  const [kind, setKind] = useState<Kind>("expense");
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const refresh = useCallback(() => {
    for (const k of [keys.categories, keys.home, ["finance", "transactions"], ["finance", "budget"], ["finance", "reports"]]) {
      qc.invalidateQueries({ queryKey: k });
    }
  }, [qc]);
  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    refresh();
  }, [refresh]);

  const tree = useMemo(() => q.data?.categories ?? [], [q.data]);
  const count = (k: Kind) => tree.filter((c) => c.kind === k && !c.archived)
    .reduce((n, c) => n + (c.children?.filter((x) => !x.archived).length || 1), 0);
  const groups = tree.filter((c) => c.kind === kind);
  const active = groups.filter((c) => !c.archived);
  const archived = [
    ...groups.filter((c) => c.archived),
    ...groups.filter((c) => !c.archived).flatMap((c) => (c.children ?? []).filter((x) => x.archived).map((x) => ({ ...x, color: x.color ?? c.color, name: `${c.name} › ${x.name}` }))),
  ];

  const restore = async (c: Category) => {
    try {
      await api(`/finance/categories/${c.id}`, { method: "PATCH", body: { archived: false } });
      setToast(t.category.restored(c.name));
      refresh();
    } catch (e) {
      setToast(e instanceof ApiError ? e.message : String(e));
    }
  };

  return (
    <main className="screen no-fab" data-page="category">
      <header className="topbar">
        <div className="topbar-date">{t.category.top}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <div className="fire-titlebar">
        <Link href="/settings" className="icon-btn" aria-label={t.category.back}><ChevronLeft /></Link>
        <h1 className="disp page-title">{t.category.title}</h1>
      </div>

      {q.error && q.error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{q.error.message}</span>
          <button className="chip" onClick={() => q.refetch()}>{t.common.retry}</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          <section className="cat-side">
            <div className="kind-tabs" role="radiogroup" aria-label={t.category.kindGroup}>
              {(["expense", "income"] as Kind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setShowArchived(false); }}>
                  {t.category.kind[k]}{q.data ? <span className="tn cat-count">{count(k)}</span> : null}
                </button>
              ))}
            </div>
            <p className="set-note" style={{ margin: "12px 0 0" }}>
              {kind === "expense"
                ? t.category.expenseNote
                : t.category.incomeNote}
            </p>
            <button className="primary-btn cat-add" onClick={() => setSheet({ add: true })}>
              <Plus size={20} /> {t.category.addKind(t.category.kindLower[kind])}
            </button>
          </section>
        </div>

        <div className="desk-main">
          {q.isPending && <Loading><SkelRows n={8} head={false} /><SkelCards n={2} head={false} /></Loading>}
          {q.isSuccess && active.length === 0 && (
            <div className="empty">
              <p>{t.category.empty(t.category.kindLower[kind])}</p>
              <button onClick={() => setSheet({ add: true })}>{t.category.add}</button>
            </div>
          )}
          {active.length > 0 && (
            <ul className="cat-list" aria-label={t.category.listAria(t.category.kind[kind])}>
              {active.map((c) => {
                const kids = (c.children ?? []).filter((x) => !x.archived);
                return (
                  <li key={c.id} className="cat-item" data-group={kids.length > 0 || undefined}>
                    <button className="row catm-row" onClick={() => setSheet({ edit: c })}>
                      <Badge color={c.color} icon={c.icon ?? "shapes"} />
                      <span className="row-body">
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span className="row-title" style={{ display: "block" }}>{c.name}</span>
                          {(kids.length > 0 || c.system_key) && (
                            <span className="row-sub" style={{ display: "block" }}>
                              {[kids.length ? t.category.subs(kids.length) : null, c.system_key ? t.category.system : null].filter(Boolean).join(", ")}
                            </span>
                          )}
                        </span>
                        <ChevronRight size={18} />
                      </span>
                    </button>
                    {kids.length > 0 && (
                      <ul className="cat-kids">
                        {kids.map((x) => (
                          <li key={x.id}>
                            <button className="row catm-row cat-kid" onClick={() => setSheet({ edit: { ...x, color: x.color ?? c.color } })}>
                              <Badge color={x.color ?? c.color} icon={x.icon ?? c.icon ?? "shapes"} />
                              <span className="row-body">
                                <span style={{ flex: 1, minWidth: 0 }}>
                                  <span className="row-title" style={{ display: "block" }}>{x.name}</span>
                                  {x.system_key && <span className="row-sub" style={{ display: "block" }}>{t.category.system}</span>}
                                </span>
                                <ChevronRight size={18} />
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!c.system_key && kids.length > 0 && (
                      <button className="link-btn cat-addkid" onClick={() => setSheet({ add: true, parentId: c.id })}>
                        {t.category.addIn(c.name)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {archived.length > 0 && (
            <section className="cat-archived">
              <button className="link-btn" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
                {showArchived ? t.category.hide : t.category.show}{t.category.archivedN(archived.length)}
              </button>
              {showArchived && (
                <ul className="cat-list">
                  {archived.map((c) => (
                    <li key={c.id} className="cat-item">
                      <div className="row catm-row" data-off="true">
                        <Badge color={c.color} icon={c.icon ?? "shapes"} />
                        <span className="row-body">
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span className="row-title" style={{ display: "block" }}>{c.name}</span>
                            <span className="row-sub" style={{ display: "block" }}>{t.category.notShown}</span>
                          </span>
                          <button className="chip" onClick={() => restore(c)}>{t.category.restore}</button>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>

      {sheet && (
        <CategorySheet
          editing={"edit" in sheet ? sheet.edit : undefined}
          kind={"edit" in sheet ? sheet.edit.kind : kind}
          parentId={"add" in sheet ? sheet.parentId : undefined}
          groups={tree}
          onClose={() => setSheet(null)}
          onSaved={saved}
        />
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}
