"use client";

import type { ButtonHTMLAttributes, FormEventHandler, ReactNode } from "react";
import type { Delta, OrderStatus } from "@/domain/schema";
import {
  DISTRIBUTOR_STATUS_LABEL,
  STATUS_LABEL,
  dateTime,
  relativeDay,
  rupees,
} from "@/lib/client/format";
import { useT } from "@/lib/i18n";

/** The app's small set of building blocks. Screens compose these and add nothing ad hoc. */

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  primary: "bg-brand text-on-brand hover:bg-brand-strong shadow-card",
  secondary: "bg-surface text-ink border border-line-strong hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-line/60 hover:text-ink",
  danger: "text-danger hover:bg-danger-soft",
};
const SIZE: Record<Size, string> = {
  sm: "min-h-9 px-3 text-sm gap-1.5 rounded-lg",
  md: "min-h-11 px-4 text-[15px] gap-2 rounded-xl",
  lg: "min-h-13 px-6 text-base gap-2.5 rounded-2xl",
};

/** Classes for anything that should look like a button (also used on links). */
export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  return `inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${extra}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

/** A square button holding only an icon. `label` is what a screen reader says. */
export function IconButton({
  label,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 transition-colors hover:bg-line/60 hover:text-ink disabled:pointer-events-none disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

export function Card({
  children,
  className = "",
  as: Tag = "div",
  onSubmit,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "aside" | "form";
  /** Only meaningful with as="form". */
  onSubmit?: FormEventHandler;
}) {
  return (
    <Tag
      className={`rounded-2xl border border-line bg-surface shadow-card ${className}`}
      onSubmit={onSubmit}
    >
      {children}
    </Tag>
  );
}

type Tone = "neutral" | "brand" | "warn" | "danger" | "info";
const TONE: Record<Tone, string> = {
  neutral: "bg-line/70 text-ink-2",
  brand: "bg-brand-soft text-brand-strong",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold leading-5 ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

// The shop waits on "sent"; the distributor must act on it. Same status,
// different urgency, so each site colours it its own way.
const STORE_TONE: Record<OrderStatus, Tone> = {
  draft: "warn",
  sent: "info",
  accepted: "brand",
  dispatched: "brand",
  delivered: "neutral",
  declined: "danger",
  cancelled: "neutral",
};
const DISTRIBUTOR_TONE: Record<OrderStatus, Tone> = {
  ...STORE_TONE,
  sent: "warn",
  accepted: "info",
};

export function StatusPill({
  status,
  audience = "store",
}: {
  status: OrderStatus;
  audience?: "store" | "distributor";
}) {
  const t = useT();
  return audience === "distributor" ? (
    <Pill tone={DISTRIBUTOR_TONE[status]}>{t(DISTRIBUTOR_STATUS_LABEL[status])}</Pill>
  ) : (
    <Pill tone={STORE_TONE[status]}>{t(STATUS_LABEL[status])}</Pill>
  );
}

export const DELTA: Record<Delta, { label: string; tone: Tone }> = {
  new: { label: "नया", tone: "info" },
  more: { label: "पिछली बार से ज़्यादा", tone: "brand" },
  less: { label: "पिछली बार से कम", tone: "warn" },
  same: { label: "पिछली बार जितना", tone: "neutral" },
};

/** How a line compares with the same product on the order before. */
export function DeltaPill({ delta }: { delta: Delta | null }) {
  const t = useT();
  if (!delta) return null;
  return <Pill tone={DELTA[delta].tone}>{t(DELTA[delta].label)}</Pill>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 lg:mb-7">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight lg:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[15px] text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[13px] font-bold uppercase tracking-wider text-ink-3">{children}</h2>
      {aside}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        {icon}
      </span>
      <p className="mt-4 text-lg font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-sm text-[15px] text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

/** Shown when a screen could not load its data. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-soft px-5 py-4">
      <p className="font-medium text-danger">{t("Data नहीं खुला। Network देखिये।")}</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t("फिर कोशिश कीजिये")}
      </Button>
    </Card>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-[15px] text-ink text-ellipsis placeholder:text-ellipsis placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-ink-2">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1.5 block text-sm text-danger">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1.5 block text-sm text-ink-3">{hint}</span>
      )}
    </label>
  );
}

/** One headline number with its label. */
export function Stat({
  label,
  value,
  sub,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: "neutral" | "warn";
}) {
  return (
    <Card className="px-4 py-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium leading-snug text-ink-2">{label}</p>
        {icon && (
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
              tone === "warn" ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand"
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="mt-1 text-[26px] font-bold leading-tight tabular-nums tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-sm leading-snug text-ink-3">{sub}</p>}
    </Card>
  );
}

/** The inside of one order row: when, how much, and where it stands. */
export function OrderRowBody({
  order,
  children,
}: {
  order: {
    status: OrderStatus;
    created_at: string;
    estimated_total: number | null;
    line_count: number;
    /** Whose inbox a placed order is in. */
    distributor_name?: string | null;
  };
  /** Anything more to say about it, under the date. */
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{dateTime(order.created_at)}</span>
        <span className="block truncate text-sm text-ink-3">
          {relativeDay(order.created_at, t.lang)} · {t("{n} items", { n: order.line_count })}
          {order.distributor_name ? ` · ${order.distributor_name}` : ""}
        </span>
        {children && <span className="mt-1 flex flex-wrap gap-1 empty:hidden">{children}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row-reverse sm:items-center sm:gap-3">
        <span className="w-20 text-right font-semibold tabular-nums">
          {rupees(order.estimated_total)}
        </span>
        <StatusPill status={order.status} />
      </span>
    </>
  );
}

/** A detail panel: beside the list on a laptop, a full screen over it on a phone. */
export const detailPanelClass =
  "print-plain fixed inset-0 z-40 overflow-y-auto bg-bg p-4 lg:sticky lg:inset-auto lg:top-9 lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0";
