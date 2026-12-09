"use client";

import { useState } from "react";
import { Card, LoadError, PageHeader, SectionTitle, Skeleton, inputClass } from "@/components/ui";
import type { DayAccounts } from "@/lib/accounts/store";
import { useResource } from "@/lib/client/api";
import { amountText, dayText, exactRupees, localDay } from "@/lib/client/format";
import { useQuery } from "@/lib/client/query";
import { useOnOrdersChanged } from "@/lib/client/statusWatch";
import { useT } from "@/lib/i18n";
import type { Split } from "@/lib/stock/compute";

function Row({ label, split, strong = false }: { label: string; split: Split; strong?: boolean }) {
  return (
    <tr className={`border-b border-line last:border-b-0 ${strong ? "font-bold" : ""}`}>
      <th scope="row" className="py-3 pr-3 text-left font-[inherit]">
        {label}
      </th>
      <td className="py-3 text-right tabular-nums">{exactRupees(split.cash)}</td>
      <td className="py-3 pl-3 text-right tabular-nums">{exactRupees(split.online)}</td>
      <td className="py-3 pl-3 text-right font-semibold tabular-nums">{exactRupees(split.total)}</td>
    </tr>
  );
}

/** The day's accounts: shown here, and said aloud only when the shopkeeper asks. */
export function AccountsScreen() {
  const t = useT();
  const linked = useQuery("day");
  const [chosen, setDay] = useState<string | null>(null);
  const day = chosen ?? linked ?? localDay();
  const resource = useResource<{ accounts: DayAccounts }>(`/api/store/accounts?day=${day}`);
  useOnOrdersChanged(resource.reload);
  const accounts = resource.data?.accounts;

  return (
    <>
      <PageHeader
        title={t("Day's accounts")}
        subtitle={t("Sales, profit and losses for one day.")}
        actions={
          <input
            type="date"
            className={inputClass}
            aria-label={t("Date")}
            max={localDay()}
            value={day}
            onChange={(event) => event.target.value && setDay(event.target.value)}
          />
        }
      />
      {resource.error && !accounts ? (
        <LoadError onRetry={resource.reload} />
      ) : !accounts ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
          <Card as="section" className="p-5 lg:p-6">
            <p className="text-sm text-ink-2">{dayText(accounts.day, t.lang)}</p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-surface-2 p-4">
                <p className="text-[13px] font-medium uppercase tracking-wider text-ink-3">{t("Net profit today")}</p>
                <p className={`mt-1 text-[34px] font-bold leading-tight tabular-nums ${accounts.day_profit < 0 ? "text-danger" : "text-brand"}`}>
                  {exactRupees(accounts.day_profit)}
                </p>
              </div>
              <div className="rounded-2xl bg-surface-2 p-4">
                <p className="text-[13px] font-medium uppercase tracking-wider text-ink-3">{t("Total sold today")}</p>
                <p className="mt-1 text-[34px] font-bold leading-tight tabular-nums">{exactRupees(accounts.sales.total)}</p>
                <p className="text-sm text-ink-3">{t("{n} bills", { n: accounts.bills })}</p>
              </div>
            </div>
            <p className="mt-6 text-[13px] font-semibold uppercase tracking-wider text-ink-3">{t("Breakdown")}</p>
            <table className="mt-2 w-full text-[15px]">
              <thead>
                <tr className="border-b border-line text-[13px] uppercase tracking-wider text-ink-3">
                  <th />
                  <th className="pb-2 text-right">{t("Cash")}</th>
                  <th className="pb-2 pl-3 text-right">{t("Online")}</th>
                  <th className="pb-2 pl-3 text-right">{t("Total")}</th>
                </tr>
              </thead>
              <tbody>
                <Row label={t("Sales")} split={accounts.sales} />
                <Row label={t("Cost of the goods sold")} split={accounts.cost} />
                <Row label={t("Profit before losses")} split={accounts.profit} />
                <tr className="border-b border-line">
                  <th scope="row" colSpan={3} className="py-3 pr-3 text-left font-normal">
                    {t("Loss from expired, damaged or lost goods")}
                  </th>
                  <td className="py-3 pl-3 text-right font-semibold tabular-nums text-danger">−{exactRupees(accounts.loss)}</td>
                </tr>
                <tr className="font-bold">
                  <th scope="row" colSpan={3} className="py-3 pr-3 text-left">
                    {t("Net profit today")}
                  </th>
                  <td className={`py-3 pl-3 text-right tabular-nums ${accounts.day_profit < 0 ? "text-danger" : "text-brand"}`}>
                    {exactRupees(accounts.day_profit)}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm text-ink-2">
              {t("Rent, electricity and salaries are not included.")}
            </p>
            {accounts.cost_unknown > 0 && (
              <p className="mt-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
                {t("The cost of {n} items is not known, so the profit is a little too high.", { n: accounts.cost_unknown })}
              </p>
            )}
          </Card>
          <div className="space-y-6">
            <section>
              <SectionTitle>{t("Goods lost")}</SectionTitle>
              <Card className="overflow-hidden">
                {accounts.losses.length === 0 ? (
                  <p className="px-4 py-4 text-[15px] text-ink-3">{t("None on this day.")}</p>
                ) : (
                  <ul>
                    {accounts.losses.map((loss, index) => (
                      <li key={index} className="flex justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0">
                        <span className="min-w-0">
                          <span className="block font-medium">{loss.label}</span>
                          <span className="block text-sm text-ink-3">
                            {amountText(loss.quantity)} · {t({ expired: "Expired", damaged: "Damaged", lost: "Lost" }[loss.reason])}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">{exactRupees(loss.value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>
            <section>
              <SectionTitle>{t("Paid to agencies")}</SectionTitle>
              <Card className="px-4 py-4">
                <p className="text-2xl font-bold tabular-nums">{exactRupees(accounts.agency_payments.total)}</p>
                <p className="text-sm text-ink-2">
                  {t("Cash {cash} · online {online}", {
                    cash: exactRupees(accounts.agency_payments.cash),
                    online: exactRupees(accounts.agency_payments.online),
                  })}
                </p>
                <p className="mt-1 text-sm text-ink-3">{t("This pays for goods, so it is not a loss.")}</p>
                {accounts.agency_payments.waiting > 0 && (
                  <p className="mt-1 text-sm text-warn">
                    {t("{amount} more is waiting to be confirmed.", { amount: exactRupees(accounts.agency_payments.waiting) })}
                  </p>
                )}
              </Card>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
