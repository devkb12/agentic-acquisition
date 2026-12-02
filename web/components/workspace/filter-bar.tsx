"use client";

// Independent firm filters, one button each (State, Attorneys, Est. revenue,
// Fit score, Verification, Practice area). Each opens its own panel; filters
// combine with AND, choices inside one filter combine with OR. Counts beside
// each choice are computed with every *other* filter applied, so they show
// how many firms that choice would leave.
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { categoriesIn, CATEGORIES } from "@/lib/profile";
import { money } from "@/lib/format";
import type { FirmSummary } from "@/lib/types";

export interface Range {
  min: string;
  max: string;
}

export interface Filters {
  states: string[];
  attorneys: Range;
  revenue: Range; // $ millions
  score: Range;
  verification: string[]; // count labels, plus "check" and "no-placeholder"
  practices: string[];
}

export const emptyFilters = (): Filters => ({
  states: [],
  attorneys: { min: "", max: "" },
  revenue: { min: "", max: "" },
  score: { min: "", max: "" },
  verification: [],
  practices: [],
});

type Key = keyof Filters;

const COUNT_LABELS = ["Verified", "Partially verified", "Estimated", "Missing"];

const ATTORNEY_PRESETS = [
  { label: "1–9", min: "1", max: "9" },
  { label: "10–49", min: "10", max: "49" },
  { label: "50–149", min: "50", max: "149" },
  { label: "150–400", min: "150", max: "400" },
  { label: "Over 400", min: "401", max: "" },
];
const REVENUE_PRESETS = [
  { label: "Under $1M", min: "", max: "1" },
  { label: "$1M–$5M", min: "1", max: "5" },
  { label: "$5M–$10M", min: "5", max: "10" },
  { label: "$10M–$25M", min: "10", max: "25" },
  { label: "$25M–$100M", min: "25", max: "100" },
  { label: "$100M+", min: "100", max: "" },
];
const SCORE_PRESETS = [
  { label: "80–100", min: "80", max: "100" },
  { label: "60–79", min: "60", max: "79" },
  { label: "40–59", min: "40", max: "59" },
  { label: "Under 40", min: "", max: "39" },
];

const num = (s: string): number | null => {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** Base revenue: the modeled base, else the midpoint of the range. */
export function revenueOf(f: FirmSummary): number | null {
  if (f.revenueBase !== null) return f.revenueBase;
  if (f.revenueLow !== null && f.revenueHigh !== null) return (f.revenueLow + f.revenueHigh) / 2;
  return null;
}

const countLabel = (f: FirmSummary) => f.attorneysLabel ?? (f.attorneys === null ? "Missing" : "Estimated");
const practicesOf = (f: FirmSummary) => categoriesIn(f.practiceAreas.join(" "));

function inRange(v: number | null, r: Range, scale = 1): boolean {
  const lo = num(r.min);
  const hi = num(r.max);
  if (lo === null && hi === null) return true;
  if (v === null) return false;
  return (lo === null || v >= lo * scale) && (hi === null || v <= hi * scale);
}

function passes(f: FirmSummary, x: Filters, skip?: Key): boolean {
  if (skip !== "states" && x.states.length && !x.states.includes(f.state)) return false;
  if (skip !== "attorneys" && !inRange(f.attorneys, x.attorneys)) return false;
  if (skip !== "revenue" && !inRange(revenueOf(f), x.revenue, 1e6)) return false;
  if (skip !== "score" && !inRange(f.score, x.score)) return false;
  if (skip !== "verification" && x.verification.length) {
    const labels = x.verification.filter((v) => COUNT_LABELS.includes(v));
    if (labels.length && !labels.includes(countLabel(f))) return false;
    if (x.verification.includes("check") && !f.dataCheck) return false;
    if (x.verification.includes("no-placeholder") && f.attorneysPlaceholder) return false;
  }
  if (skip !== "practices" && x.practices.length) {
    const p = practicesOf(f);
    if (!x.practices.some((k) => p.includes(k))) return false;
  }
  return true;
}

export function applyFilters(firms: FirmSummary[], x: Filters): FirmSummary[] {
  return firms.filter((f) => passes(f, x));
}

export function activeCount(x: Filters): number {
  const r = (v: Range) => Boolean(v.min || v.max);
  return (
    (x.states.length ? 1 : 0) +
    (r(x.attorneys) ? 1 : 0) +
    (r(x.revenue) ? 1 : 0) +
    (r(x.score) ? 1 : 0) +
    (x.verification.length ? 1 : 0) +
    (x.practices.length ? 1 : 0)
  );
}

function rangeText(r: Range, fmt: (n: number) => string): string | null {
  const lo = num(r.min);
  const hi = num(r.max);
  if (lo === null && hi === null) return null;
  if (lo !== null && hi !== null) return `${fmt(lo)}–${fmt(hi)}`;
  return lo !== null ? `${fmt(lo)}+` : `up to ${fmt(hi!)}`;
}

export function FilterBar({
  firms,
  value,
  onChange,
}: {
  /** Firms before these filters (search and fit/stage chips may already apply). */
  firms: FirmSummary[];
  value: Filters;
  onChange: (f: Filters) => void;
}) {
  const [open, setOpen] = useState<Key | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const set = <K extends Key>(k: K, v: Filters[K]) => onChange({ ...value, [k]: v });
  const facet = (k: Key) => firms.filter((f) => passes(f, value, k));
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const states = [...new Set(firms.map((f) => f.state).filter(Boolean))].sort();
  const stateFacet = facet("states");
  const attFacet = facet("attorneys");
  const revFacet = facet("revenue");
  const scoreFacet = facet("score");
  const verFacet = facet("verification");
  const pracFacet = facet("practices");

  const presetCount = (pool: FirmSummary[], get: (f: FirmSummary) => number | null, p: { min: string; max: string }, scale = 1) =>
    pool.filter((f) => inRange(get(f), p, scale)).length;
  const spread = (pool: FirmSummary[], get: (f: FirmSummary) => number | null) => {
    const v = pool.map(get).filter((n): n is number => n !== null);
    return v.length ? [Math.min(...v), Math.max(...v)] : null;
  };

  const attLabel = rangeText(value.attorneys, (n) => String(n));
  const revLabel = rangeText(value.revenue, (n) => `$${n}M`);
  const scoreLabel = rangeText(value.score, (n) => String(n));

  return (
    <div className="fbar" ref={ref} role="group" aria-label="Filters">
      <Pill
        id="states"
        open={open}
        setOpen={setOpen}
        label="State"
        active={value.states.length ? value.states.join(", ") : null}
        onClear={() => set("states", [])}
      >
        <p className="fpop-head">Show firms in</p>
        {states.map((s) => (
          <label key={s} className="fopt">
            <input type="checkbox" checked={value.states.includes(s)} onChange={() => set("states", toggle(value.states, s))} />
            <span>{s}</span>
            <span className="ct">{stateFacet.filter((f) => f.state === s).length}</span>
          </label>
        ))}
      </Pill>

      <RangePill
        id="attorneys"
        open={open}
        setOpen={setOpen}
        label="Attorneys"
        active={attLabel}
        value={value.attorneys}
        onSet={(r) => set("attorneys", r)}
        presets={ATTORNEY_PRESETS.map((p) => ({ ...p, count: presetCount(attFacet, (f) => f.attorneys, p) }))}
        unknown={attFacet.filter((f) => f.attorneys === null).length}
        spreadText={(() => {
          const s = spread(attFacet, (f) => f.attorneys);
          return s ? `Firms here have ${s[0]}–${s[1]} attorneys.` : null;
        })()}
        unit="attorneys"
        step={1}
      />

      <RangePill
        id="revenue"
        open={open}
        setOpen={setOpen}
        label="Est. revenue"
        active={revLabel}
        value={value.revenue}
        onSet={(r) => set("revenue", r)}
        presets={REVENUE_PRESETS.map((p) => ({ ...p, count: presetCount(revFacet, revenueOf, p, 1e6) }))}
        unknown={revFacet.filter((f) => revenueOf(f) === null).length}
        spreadText={(() => {
          const s = spread(revFacet, revenueOf);
          return s ? `Modeled base revenue here runs ${money(s[0])}–${money(s[1])}.` : null;
        })()}
        unit="$ millions"
        step={0.5}
      />

      <RangePill
        id="score"
        open={open}
        setOpen={setOpen}
        label="Fit score"
        active={scoreLabel}
        value={value.score}
        onSet={(r) => set("score", r)}
        presets={SCORE_PRESETS.map((p) => ({ ...p, count: presetCount(scoreFacet, (f) => f.score, p) }))}
        unknown={scoreFacet.filter((f) => f.score === null).length}
        spreadText={(() => {
          const s = spread(scoreFacet, (f) => f.score);
          return s ? `Scores here run ${Math.round(s[0])}–${Math.round(s[1])} out of 100.` : null;
        })()}
        unit="0–100"
        step={1}
      />

      <Pill
        id="verification"
        open={open}
        setOpen={setOpen}
        label="Verification"
        active={value.verification.length ? `${value.verification.length} selected` : null}
        onClear={() => set("verification", [])}
      >
        <p className="fpop-head">Attorney count status</p>
        {COUNT_LABELS.map((l) => (
          <label key={l} className="fopt">
            <input
              type="checkbox"
              checked={value.verification.includes(l)}
              onChange={() => set("verification", toggle(value.verification, l))}
            />
            <span>{l}</span>
            <span className="ct">{verFacet.filter((f) => countLabel(f) === l).length}</span>
          </label>
        ))}
        <p className="fpop-head">Research checks</p>
        <label className="fopt">
          <input
            type="checkbox"
            checked={value.verification.includes("check")}
            onChange={() => set("verification", toggle(value.verification, "check"))}
          />
          <span>Needs a person to check the count</span>
          <span className="ct">{verFacet.filter((f) => f.dataCheck).length}</span>
        </label>
        <label className="fopt">
          <input
            type="checkbox"
            checked={value.verification.includes("no-placeholder")}
            onChange={() => set("verification", toggle(value.verification, "no-placeholder"))}
          />
          <span>Hide placeholder counts (no attorney named)</span>
          <span className="ct">{verFacet.filter((f) => !f.attorneysPlaceholder).length}</span>
        </label>
      </Pill>

      <Pill
        id="practices"
        open={open}
        setOpen={setOpen}
        label="Practice area"
        active={value.practices.length ? (value.practices.length === 1 ? value.practices[0]! : `${value.practices.length} selected`) : null}
        onClear={() => set("practices", [])}
      >
        <p className="fpop-head">Firms whose practice areas mention</p>
        {CATEGORIES.map((c) => {
          const n = pracFacet.filter((f) => practicesOf(f).includes(c.label)).length;
          return (
            <label key={c.label} className="fopt">
              <input
                type="checkbox"
                checked={value.practices.includes(c.label)}
                onChange={() => set("practices", toggle(value.practices, c.label))}
              />
              <span>{c.label}</span>
              <span className="ct">{n}</span>
            </label>
          );
        })}
      </Pill>

      {activeCount(value) > 0 && (
        <button type="button" className="chip" onClick={() => onChange(emptyFilters())}>
          Clear all filters
        </button>
      )}
    </div>
  );
}

function Pill({
  id,
  open,
  setOpen,
  label,
  active,
  onClear,
  children,
}: {
  id: Key;
  open: Key | null;
  setOpen: (k: Key | null) => void;
  label: string;
  active: string | null;
  onClear: () => void;
  children: ReactNode;
}) {
  const isOpen = open === id;
  return (
    <div className="fpill-wrap">
      <button
        type="button"
        className="fpill"
        aria-pressed={Boolean(active)}
        aria-expanded={isOpen}
        aria-controls={`fpop-${id}`}
        onClick={() => setOpen(isOpen ? null : id)}
      >
        {active ? `${label}: ${active}` : label}
        <ChevronDown size={13} strokeWidth={1.5} aria-hidden />
      </button>
      {isOpen && (
        <div className="fpop" id={`fpop-${id}`} role="dialog" aria-label={`${label} filter`}>
          {children}
          <div className="fpop-foot">
            <button type="button" className="text-link small" onClick={onClear} disabled={!active}>
              <X size={12} strokeWidth={1.5} aria-hidden /> Clear
            </button>
            <button type="button" className="button button-small" onClick={() => setOpen(null)}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RangePill({
  id,
  open,
  setOpen,
  label,
  active,
  value,
  onSet,
  presets,
  unknown,
  spreadText,
  unit,
  step,
}: {
  id: Key;
  open: Key | null;
  setOpen: (k: Key | null) => void;
  label: string;
  active: string | null;
  value: Range;
  onSet: (r: Range) => void;
  presets: { label: string; min: string; max: string; count: number }[];
  unknown: number;
  spreadText: string | null;
  unit: string;
  step: number;
}) {
  return (
    <Pill id={id} open={open} setOpen={setOpen} label={label} active={active} onClear={() => onSet({ min: "", max: "" })}>
      <p className="fpop-head">Ranges</p>
      <div className="fpresets">
        {presets.map((p) => {
          const on = value.min === p.min && value.max === p.max;
          return (
            <button
              key={p.label}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() => onSet(on ? { min: "", max: "" } : { min: p.min, max: p.max })}
            >
              {p.label} <span className="ct">{p.count}</span>
            </button>
          );
        })}
      </div>
      <p className="fpop-head">Custom ({unit})</p>
      <div className="frange">
        <input
          className="input"
          type="number"
          min={0}
          step={step}
          inputMode="decimal"
          placeholder="No min"
          value={value.min}
          onChange={(e) => onSet({ ...value, min: e.target.value })}
          aria-label={`${label} minimum`}
        />
        <span aria-hidden>–</span>
        <input
          className="input"
          type="number"
          min={0}
          step={step}
          inputMode="decimal"
          placeholder="No max"
          value={value.max}
          onChange={(e) => onSet({ ...value, max: e.target.value })}
          aria-label={`${label} maximum`}
        />
      </div>
      {spreadText && <p className="fpop-note">{spreadText}</p>}
      {unknown > 0 && (
        <p className="fpop-note">
          {unknown} firm{unknown === 1 ? " has" : "s have"} no value yet and drop out when a range is set.
        </p>
      )}
    </Pill>
  );
}
