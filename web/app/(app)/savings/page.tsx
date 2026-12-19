"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Acara, Goal } from "@/lib/types";
import { longToday, monthShort, num, parseDate } from "@/lib/format";
import { eventRange, eventWhen, goalPlan, goalStatus } from "@/lib/savings";
import { refreshAfterMoneyChange, useAccounts, useCategories, useEvents, useGoals } from "@/lib/queries";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ChevronRight } from "@/components/Icons";
import { SyncPill } from "@/components/SyncPill";
import { Toast } from "@/components/Toast";
import { EventSheet, GoalBar, GoalFormSheet, GoalSheet } from "@/components/SavingsSheets";
import { Loading, SkelCards, SkelHero } from "@/components/Skeleton";
import { useT } from "@/lib/i18n";

type SheetState = null | { newGoal: true } | { goal: Goal } | { editGoal: Goal } | { event: Acara | null };

export default function SavingsPage() {
  const t = useT();
  const qc = useQueryClient();
  const goalsQ = useGoals();
  const eventsQ = useEvents();
  const accounts = useAccounts().data?.accounts ?? [];
  const categories = useCategories().data?.categories ?? [];
  const [sheet, setSheet] = useState<SheetState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);

  const saved = useCallback((msg: string) => {
    setSheet(null);
    setToast(msg);
    refreshAfterMoneyChange(qc);
  }, [qc]);

  const v = goalsQ.data;
  const ev = eventsQ.data;
  const active = v?.goals.filter((g) => !g.archived) ?? [];
  const archived = v?.goals.filter((g) => g.archived) ?? [];
  const total = active.reduce((a, g) => a + Math.max(g.saved, 0), 0);
  const dueGoals = active.filter((g) => g.due_this_period > 0);
  const openEvents = ev?.events.filter((e) => e.status !== "done") ?? [];
  const doneEvents = ev?.events.filter((e) => e.status === "done") ?? [];
  const error = goalsQ.error ?? eventsQ.error;
  const today = v?.today ?? ev?.today ?? "";

  const periodLine = !v ? "" : dueGoals.length === 0
    ? active.some((g) => g.per_period > 0) ? t.savings.allSet : ""
    : dueGoals.length === 1
      ? t.savings.oneDue(num(dueGoals[0].due_this_period), dueGoals[0].name)
      : t.savings.manyDue(num(v.planned_savings), dueGoals.length);

  return (
    <main className="screen no-fab" data-page="savings">
      <header className="topbar">
        <div className="topbar-date">{today ? longToday(today) : " "}</div>
        <SyncPill />
        <ThemeToggle />
      </header>
      <h1 className="disp page-title">{t.savings.title}</h1>

      {error && error.status !== 401 && (
        <div className="banner-error" role="alert">
          <span style={{ flex: 1 }}>{error.message}</span>
          <button className="chip" onClick={() => { goalsQ.refetch(); eventsQ.refetch(); }}>{t.common.retry}</button>
        </div>
      )}

      <div className="desk">
        <div className="desk-aside">
          {goalsQ.isPending && <Loading><SkelHero meter={false} /><SkelCards n={1} head={false} /></Loading>}
          {v && (
            <section className="sv-hero">
              <h2>{t.savings.collected}</h2>
              <div className="disp tn sv-total"><span>Rp</span>{num(total)}</div>
              {periodLine && <p>{periodLine}{dueGoals.length > 0 && t.savings.cutNote}</p>}
              {ev && ev.event_reserve > 0 && <p>{t.savings.eventReserve(num(ev.event_reserve))}</p>}
            </section>
          )}

          {v && v.accounts.length > 0 && (
            <section className="sv-accounts" aria-labelledby="h-acc">
              <h2 id="h-acc">{t.savings.accounts}</h2>
              <table>
                <thead><tr><th scope="col">{t.savings.account}</th><th scope="col">{t.savings.balance}</th><th scope="col">{t.savings.free}</th></tr></thead>
                <tbody>
                  {v.accounts.map((a) => (
                    <tr key={a.id}>
                      <th scope="row">{a.name}</th>
                      <td className="tn" data-neg={a.balance < 0}>{a.balance < 0 ? "−" : ""}{num(a.balance)}</td>
                      <td className="tn" data-neg={a.free < 0}>{a.free < 0 ? "−" : ""}{num(a.free)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <Link href="/retirement" className="fire-link" data-testid="fire-link">
            <span style={{ flex: 1 }}>
              <b>{t.savings.fire}</b>
              <small>{t.savings.fireSub}</small>
            </span>
            <ChevronRight />
          </Link>
        </div>

        <div className="desk-main">
          {goalsQ.isPending && <Loading><SkelCards n={4} tall head={false} /></Loading>}
          <section aria-labelledby="h-goals">
            <div className="sv-head">
              <h2 id="h-goals">{t.savings.goals}</h2>
              {v && <button className="link-btn" onClick={() => setSheet({ newGoal: true })}>{t.savings.add}</button>}
            </div>
            {v && active.length === 0 && (
              <div className="empty">
                <p>{t.savings.goalsEmpty}</p>
                <button className="link-btn" onClick={() => setSheet({ newGoal: true })}>{t.savings.newGoal}</button>
              </div>
            )}
            <ul className="sv-goals">
              {active.map((g) => {
                const status = goalStatus(g);
                return (
                  <li key={g.id}>
                    <button className="sv-goal" onClick={() => setSheet({ goal: g })}>
                      <span className="sv-goal-name">{g.name}</span>
                      <span className="sv-goal-amt tn"><b data-neg={g.saved < 0}>{g.saved < 0 ? "−" : ""}{num(g.saved)}</b> / {num(g.target_amount)}</span>
                      <span className="sv-goal-bar"><GoalBar g={g} /></span>
                      <span className="sv-goal-meta">{goalPlan(g)}</span>
                      {status && <span className="sv-goal-status" data-due={g.due_this_period > 0}>{status}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {archived.length > 0 && (
              <details className="sv-more">
                <summary>{t.savings.archived(archived.length)}</summary>
                <ul className="sv-goals">
                  {archived.map((g) => (
                    <li key={g.id}>
                      <button className="sv-goal" data-off="true" onClick={() => setSheet({ goal: g })}>
                        <span className="sv-goal-name">{g.name}</span>
                        <span className="sv-goal-amt tn"><b>{num(g.saved)}</b> / {num(g.target_amount)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <section aria-labelledby="h-events" style={{ marginTop: 26 }}>
            <div className="sv-head">
              <h2 id="h-events">{t.savings.events}</h2>
              {ev && <button className="link-btn" onClick={() => setSheet({ event: null })}>{t.savings.add}</button>}
            </div>
            {ev && openEvents.length === 0 && (
              <div className="empty">
                <p>{t.savings.eventsEmpty}</p>
                <button className="link-btn" onClick={() => setSheet({ event: null })}>{t.savings.newEvent}</button>
              </div>
            )}
            <ul className="sv-events">
              {(showDone ? [...openEvents, ...doneEvents] : openEvents).map((e) => {
                const d = parseDate(e.start_date);
                const over = e.spent > e.budget;
                return (
                  <li key={e.id}>
                    <button className="sv-event" data-status={e.status} onClick={() => setSheet({ event: e })}>
                      <span className="bill-date" aria-hidden="true"><span>{d.getDate()}</span><span>{monthShort(d.getMonth())}</span></span>
                      <span className="sv-event-body">
                        <span className="sv-event-name">{e.name}</span>
                        <span className="sv-event-when">{eventRange(e)}, {eventWhen(e, today).toLowerCase()}</span>
                        <span className="sv-event-src">{e.goal_name ? t.savings.fromGoal(e.goal_name) : t.savings.fromMonthly}</span>
                      </span>
                      <span className="sv-event-amt tn">
                        <b data-over={over}>{num(e.spent)}</b>
                        <span>{t.savings.of(num(e.budget))}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {doneEvents.length > 0 && (
              <button className="link-btn" style={{ marginLeft: 20 }} onClick={() => setShowDone(!showDone)}>
                {showDone ? t.savings.hideDone : t.savings.showDone(doneEvents.length)}
              </button>
            )}
          </section>
        </div>
      </div>

      {sheet && "newGoal" in sheet && <GoalFormSheet accounts={accounts} onClose={() => setSheet(null)} onSaved={saved} />}
      {sheet && "editGoal" in sheet && <GoalFormSheet editing={sheet.editGoal} accounts={accounts} onClose={() => setSheet(null)} onSaved={saved} />}
      {sheet && "goal" in sheet && (
        <GoalSheet goal={sheet.goal} accounts={accounts} onClose={() => setSheet(null)} onSaved={saved} onEdit={() => setSheet({ editGoal: sheet.goal })} />
      )}
      {sheet && "event" in sheet && (
        <EventSheet editing={sheet.event ?? undefined} today={today} goals={v?.goals ?? []} categories={categories} onClose={() => setSheet(null)} onSaved={saved} />
      )}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
    </main>
  );
}
