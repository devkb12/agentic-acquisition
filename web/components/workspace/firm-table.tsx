"use client";

// The ranked firm table: search, sort, fit and stage chips, save toggles and
// a status menu that opens the firm's review panel.
import { Bookmark, BookmarkCheck, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DECISIONS, FITS, STAGES, fitRank } from "@/lib/fit";
import { NO_DATA, compact, money, place, range } from "@/lib/format";
import { FilterBar, activeCount, applyFilters, emptyFilters, revenueOf, type Filters } from "./filter-bar";
import { focusMatches, inSizeBand } from "@/lib/profile";
import type { Profile } from "@/lib/api";
import type { FirmSummary, Fit, Stage } from "@/lib/types";
import { FitPill, Monogram, ScoreBar, StatusTag, fitShort, stageClass } from "../ui";

type Sort = "best" | "focus" | "score-desc" | "score-asc" | "attorneys" | "attorneys-asc" | "revenue" | "revenue-asc" | "name" | "recent";

const SORTS: { value: Sort; label: string }[] = [
  { value: "best", label: "Best fit first" },
  { value: "focus", label: "Best match to my focus" },
  { value: "score-desc", label: "Highest score" },
  { value: "score-asc", label: "Lowest score" },
  { value: "attorneys", label: "Most attorneys" },
  { value: "attorneys-asc", label: "Fewest attorneys" },
  { value: "revenue", label: "Highest est. revenue" },
  { value: "revenue-asc", label: "Lowest est. revenue" },
  { value: "name", label: "Name A–Z" },
  { value: "recent", label: "Recently researched" },
];

function revenueCell(f: FirmSummary): string | null {
  if (f.revenueLow !== null && f.revenueHigh !== null) return `${money(f.revenueLow)} – ${money(f.revenueHigh)}`;
  return f.revenue ? range(f.revenue).replace(/\s*\(.*\)\s*$/, "") : null;
}

export interface TableFilters {
  fit: Fit | "";
  stage: Stage | "";
}

export function FirmTable({
  firms,
  title,
  profile,
  saved,
  pinned,
  onToggleSave,
  initialFilters,
  tour,
  emptyHint,
}: {
  firms: FirmSummary[];
  title: string;
  profile: Profile | null;
  saved: string[];
  pinned: string[];
  onToggleSave: (f: FirmSummary) => void;
  initialFilters?: Partial<TableFilters>;
  tour?: boolean;
  emptyHint?: string;
}) {
  const router = useRouter();
  const hasLive = firms.some((f) => !f.sample);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("best");
  const [fit, setFit] = useState<Fit | "">(initialFilters?.fit ?? "");
  const [stage, setStage] = useState<Stage | "">(initialFilters?.stage ?? "");
  const [hideSample, setHideSample] = useState(hasLive);
  // Every filter is visible and independent. The reviewer's focus states start as the State filter,
  // shown on its button, instead of hiding other states silently.
  const [filters, setFilters] = useState<Filters>(() => ({ ...emptyFilters(), states: profile?.states ?? [] }));
  // Rows rise in on the first load only; sorting and filtering never replay it.
  const [arriving, setArriving] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setArriving(false), 900);
    return () => clearTimeout(t);
  }, []);

  const base = useMemo(() => firms.filter((f) => !(hideSample && f.sample)), [firms, hideSample]);

  // Firms after search and the fit/stage chips; the filter bar counts against these.
  const searched = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return base.filter(
      (f) =>
        (!fit || f.fit === fit) &&
        (!stage || f.stage === stage) &&
        (!needle || `${f.name} ${f.city} ${f.state} ${f.domain ?? ""} ${f.practiceAreas.join(" ")}`.toLowerCase().includes(needle)),
    );
  }, [base, q, fit, stage]);

  const rows = useMemo(() => {
    const out = applyFilters(searched, filters);
    const focusScore = (f: FirmSummary) => focusMatches(f, profile).length * 2 + (inSizeBand(f, profile) ? 1 : 0);
    const byBest = (a: FirmSummary, b: FirmSummary) => fitRank(a.fit) - fitRank(b.fit) || (b.score ?? -1) - (a.score ?? -1);
    out.sort((a, b) => {
      switch (sort) {
        case "focus":
          return focusScore(b) - focusScore(a) || byBest(a, b);
        case "score-desc":
          return (b.score ?? -1) - (a.score ?? -1);
        case "score-asc":
          return (a.score ?? 101) - (b.score ?? 101);
        case "attorneys":
          return (b.attorneys ?? -1) - (a.attorneys ?? -1);
        case "attorneys-asc":
          return (a.attorneys ?? Infinity) - (b.attorneys ?? Infinity);
        case "revenue":
          return (revenueOf(b) ?? -1) - (revenueOf(a) ?? -1);
        case "revenue-asc":
          return (revenueOf(a) ?? Infinity) - (revenueOf(b) ?? Infinity);
        case "name":
          return a.name.localeCompare(b.name);
        case "recent":
          return (b.lastResearched ?? "").localeCompare(a.lastResearched ?? "");
        default:
          return byBest(a, b);
      }
    });
    // Firms found with "Find a firm" stay on top for this session.
    const top = pinned.map((id) => base.find((f) => f.id === id)).filter((f): f is FirmSummary => Boolean(f));
    return [...top, ...out.filter((f) => !pinned.includes(f.id))];
  }, [searched, filters, sort, profile, pinned, base]);

  const chipPool = useMemo(() => applyFilters(base, filters), [base, filters]);
  const fitCount = (k: Fit) => chipPool.filter((f) => f.fit === k && (!stage || f.stage === stage)).length;
  const stageCount = (k: Stage) => chipPool.filter((f) => f.stage === k && (!fit || f.fit === fit)).length;
  const anyFilter = Boolean(q || fit || stage || activeCount(filters));
  const clear = () => {
    setQ("");
    setFit("");
    setStage("");
    setFilters(emptyFilters());
  };

  const onStage = (f: FirmSummary, value: string) => {
    router.push(`/firms/${encodeURIComponent(f.id)}?decision=${encodeURIComponent(value)}#review`);
  };
  return (
    <div className="table-panel">
      <div className="table-toolbar" data-tour={tour ? "toolbar" : undefined}>
        <div className="title">
          {title}
          <small aria-live="polite">
            {rows.length} of {base.length} shown
          </small>
        </div>
        <label className="search">
          <Search size={14} strokeWidth={1.5} aria-hidden />
          <span className="sr-only">Search firms</span>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search firm, city or practice"
          />
        </label>
        <label className="select-wrap">
          <span className="sr-only">Sort</span>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {SORTS.filter((s) => s.value !== "focus" || profile?.practices.length).map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {anyFilter && (
          <button type="button" className="chip" onClick={clear}>
            Reset
          </button>
        )}
      </div>

      <FilterBar firms={searched} value={filters} onChange={setFilters} />

      <div className="filter-row" data-tour={tour ? "filters" : undefined} role="group" aria-label="Fit and review stage">
        <button type="button" className="chip" aria-pressed={!fit} onClick={() => setFit("")}>
          All fits
        </button>
        {FITS.map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={fit === k} onClick={() => setFit(fit === k ? "" : k)}>
            {fitShort(k)} <span className="ct">{fitCount(k)}</span>
          </button>
        ))}
        <span className="divider" aria-hidden />
        <button type="button" className="chip" aria-pressed={!stage} onClick={() => setStage("")}>
          All stages
        </button>
        {STAGES.map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={stage === k} onClick={() => setStage(stage === k ? "" : k)}>
            {k} <span className="ct">{stageCount(k)}</span>
          </button>
        ))}
        {firms.some((f) => f.sample) && hasLive && (
          <label className="toggle">
            <input type="checkbox" checked={hideSample} onChange={(e) => setHideSample(e.target.checked)} /> Hide sample data
          </label>
        )}
      </div>

      {rows.length ? (
        <div className="table-scroll tall">
          <table className={`data${arriving ? " arriving" : ""}`}>
            <thead>
              <tr>
                <th>
                  <span className="sr-only">Saved</span>
                </th>
                <th>Firm</th>
                <th>Fit score</th>
                <th>Attorneys · est. revenue</th>
                <th>Practice areas</th>
                <th>Location</th>
                <th>Recent signal</th>
                <th>Review stage</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f, i) => {
                const isSaved = saved.includes(f.id);
                const focus = focusMatches(f, profile);
                const thin = f.fit === "Insufficient Information" || (f.coverage ?? 100) < 40;
                return (
                  <tr
                    key={f.id}
                    className={pinned.includes(f.id) ? "pinned" : undefined}
                    style={arriving ? { animationDelay: `${Math.min(i, 12) * 30}ms` } : undefined}
                    data-tour={tour && i === 0 ? "first-row" : undefined}
                  >
                    <td style={{ width: 44 }}>
                      <button
                        type="button"
                        className="toolbar-button"
                        aria-pressed={isSaved}
                        aria-label={isSaved ? `Remove ${f.name} from saved` : `Save ${f.name}`}
                        onClick={() => onToggleSave(f)}
                      >
                        {isSaved ? <BookmarkCheck size={15} strokeWidth={1.5} /> : <Bookmark size={15} strokeWidth={1.5} />}
                      </button>
                    </td>
                    <td>
                      <div className="firm-cell">
                        <Monogram name={f.name} id={f.id} />
                        <div style={{ minWidth: 0 }}>
                          <Link href={`/firms/${encodeURIComponent(f.id)}`} className="name" title={f.name}>
                            {f.name}
                          </Link>
                          <div className="sub">
                            <Link href={`/firms/${encodeURIComponent(f.id)}`} className="view" tabIndex={-1}>
                              Open file →
                            </Link>
                            {pinned.includes(f.id) && <span>Looked up this session</span>}
                            {f.sample && <span className="tag sample">Sample</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="score-cell">
                      <div className="top">
                        <span className="pct">{f.score !== null ? `${f.score}%` : "—"}</span>
                        <FitPill fit={f.fit} />
                      </div>
                      <ScoreBar value={f.score} muted={thin} />
                      <div className="cov">
                        {f.coverage !== null ? `${f.coverage}% of model had evidence` : NO_DATA}
                      </div>
                    </td>
                    <td className="fig-cell">
                      <div className="count">
                      {f.attorneys !== null ? <b>{compact(f.attorneys)}</b> : <span className="muted-note">{NO_DATA}</span>}
                      {f.attorneysLabel ? (
                        <span
                          className={`tag ${f.attorneysPlaceholder ? "missing" : f.attorneysStatus}`}
                          title={f.attorneysConfidence !== null ? `Count confidence ${f.attorneysConfidence}/100` : undefined}
                        >
                          {f.attorneysPlaceholder ? "Placeholder" : f.attorneysLabel}
                        </span>
                      ) : (
                        f.attorneys !== null && <StatusTag status={f.attorneysStatus} />
                      )}
                      {f.dataCheck && (
                        <span className="dot warn" title="Flagged for a data check" aria-label="Flagged for a data check" />
                      )}
                      </div>
                      {revenueCell(f) && (
                        <div className="sub">
                          {revenueCell(f)} {f.revenueBasis === "Reported" ? "reported" : "est."}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="tags-cell">
                        {focus.map((c) => (
                          <span key={c} className="chip-tag focus" title="Matches your focus">
                            {c}
                          </span>
                        ))}
                        {f.practiceAreas.slice(0, focus.length ? 1 : 2).map((p) => (
                          <span key={p} className="chip-tag" title={p}>
                            {p}
                          </span>
                        ))}
                        {!f.practiceAreas.length && !focus.length && <span className="muted-note">{NO_DATA}</span>}
                      </div>
                    </td>
                    <td>{place(f.city, f.state)}</td>
                    <td className="signal-cell">
                      {f.signal ? (
                        <>
                          <b>{f.signal.kind}</b>
                          <span className="clamp">{f.signal.text}</span>
                        </>
                      ) : (
                        <span className="muted-note">No recent signal</span>
                      )}
                    </td>
                    <td>
                      <label className="select-wrap">
                        <span className="sr-only">Review stage for {f.name}</span>
                        <select
                          className={`stage-select ${stageClass(f.stage)}`}
                          value={f.stage}
                          onChange={(e) => onStage(f, e.target.value)}
                        >
                          <option value={f.stage}>{f.stage}</option>
                          <optgroup label="Record a decision…">
                            {DECISIONS.filter((d) => d !== f.stage).map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </label>
                      {f.queuedFit && <div className="muted-note" style={{ marginTop: 4 }}>◦ Fit changed since queued</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <span className="glyph-mark" aria-hidden>◦</span>
          <b>No firms match</b>
          <span>{emptyHint ?? "Try a different search or clear the filters."}</span>
          {anyFilter && (
            <button type="button" className="text-link" onClick={clear}>
              Clear filters <span aria-hidden>↻</span>
            </button>
          )}
        </div>
      )}

      <div className="table-foot">
        <span className="left">
          <span className="dot warn" aria-hidden /> Research from public websites, Google Maps, Sunbiz and USAspending.
          Attorney counts and revenue are estimates unless tagged Verified; revenue is modeled (attorneys × revenue per attorney) unless marked reported.
        </span>
        <span>Scores support, not replace, human judgment.</span>
      </div>
    </div>
  );
}
