"use client";

// The ranked firm table: search, sort, fit and stage chips, save toggles and
// a status menu that opens the firm's review panel.
import { Bookmark, BookmarkCheck, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DECISIONS, FITS, STAGES, fitRank } from "@/lib/fit";
import { NO_DATA, compact, money, place, range } from "@/lib/format";
import { focusMatches, inSizeBand } from "@/lib/profile";
import type { Profile } from "@/lib/api";
import type { FirmSummary, Fit, Stage } from "@/lib/types";
import { FitPill, Monogram, ScoreBar, StatusTag, fitShort, stageClass } from "../ui";

type Sort = "best" | "focus" | "score-desc" | "score-asc" | "attorneys" | "attorneys-asc" | "revenue" | "name" | "recent";

const SORTS: { value: Sort; label: string }[] = [
  { value: "best", label: "Best fit first" },
  { value: "focus", label: "Best match to my focus" },
  { value: "score-desc", label: "Highest score" },
  { value: "score-asc", label: "Lowest score" },
  { value: "attorneys", label: "Most attorneys" },
  { value: "attorneys-asc", label: "Fewest attorneys" },
  { value: "revenue", label: "Highest est. revenue" },
  { value: "name", label: "Name A–Z" },
  { value: "recent", label: "Recently researched" },
];

/** Dropdown ranges. `none` matches firms with no value yet. */
interface Bucket {
  id: string;
  label: string;
  min?: number;
  max?: number;
  none?: boolean;
}

const SCORE_BUCKETS: Bucket[] = [
  { id: "80", label: "80–100 (strong)", min: 80, max: 100 },
  { id: "60", label: "60–79", min: 60, max: 79.999 },
  { id: "40", label: "40–59", min: 40, max: 59.999 },
  { id: "0", label: "0–39", min: 0, max: 39.999 },
  { id: "none", label: "Not scored", none: true },
];

const ATTORNEY_BUCKETS: Bucket[] = [
  { id: "1", label: "1–9", min: 1, max: 9 },
  { id: "10", label: "10–49", min: 10, max: 49 },
  { id: "50", label: "50–149", min: 50, max: 149 },
  { id: "150", label: "150–400", min: 150, max: 400 },
  { id: "401", label: "Over 400", min: 401 },
  { id: "none", label: "Unknown", none: true },
];

const REVENUE_BUCKETS: Bucket[] = [
  { id: "0", label: "Under $1M", min: 0, max: 999_999 },
  { id: "1", label: "$1M–$5M", min: 1e6, max: 4_999_999 },
  { id: "5", label: "$5M–$10M", min: 5e6, max: 9_999_999 },
  { id: "10", label: "$10M–$25M", min: 10e6, max: 24_999_999 },
  { id: "25", label: "$25M–$100M", min: 25e6, max: 99_999_999 },
  { id: "100", label: "$100M and up", min: 100e6 },
  { id: "none", label: "Not modeled", none: true },
];

function inBucket(v: number | null, id: string, buckets: Bucket[]): boolean {
  if (!id) return true;
  const b = buckets.find((x) => x.id === id);
  if (!b) return true;
  if (b.none) return v === null;
  return v !== null && (b.min === undefined || v >= b.min) && (b.max === undefined || v <= b.max);
}

function spread(values: (number | null)[]): [number, number] | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? [Math.min(...v), Math.max(...v)] : null;
}

/** Attorney-count validation labels written by the enrichment workflow. */
const COUNT_LABELS = ["Verified", "Partially verified", "Estimated", "Missing"] as const;

/** Base revenue for filtering and sorting: the modeled base, else the midpoint of the range. */
function revenueOf(f: FirmSummary): number | null {
  if (f.revenueBase !== null) return f.revenueBase;
  if (f.revenueLow !== null && f.revenueHigh !== null) return (f.revenueLow + f.revenueHigh) / 2;
  return null;
}

function numOrNull(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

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
  const [more, setMore] = useState(false);
  const [state, setState] = useState("");
  const [scoreBand, setScoreBand] = useState("");
  const [attBand, setAttBand] = useState("");
  const [revBand, setRevBand] = useState("");
  const [minAtt, setMinAtt] = useState("");
  const [maxAtt, setMaxAtt] = useState("");
  const [minRev, setMinRev] = useState("");
  const [maxRev, setMaxRev] = useState("");
  const [countLabel, setCountLabel] = useState("");
  const [checkOnly, setCheckOnly] = useState(false);
  const [hidePlaceholder, setHidePlaceholder] = useState(false);
  // Rows rise in on the first load only; sorting and filtering never replay it.
  const [arriving, setArriving] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setArriving(false), 900);
    return () => clearTimeout(t);
  }, []);
  const stateOptions = useMemo(() => [...new Set(firms.map((f) => f.state).filter(Boolean))].sort(), [firms]);
  const states = useMemo(() => profile?.states ?? [], [profile]);

  // The profile's focus states apply until a state is picked from the dropdown ("all" shows every state).
  const base = useMemo(
    () =>
      firms.filter(
        (f) =>
          !(hideSample && f.sample) && (Boolean(state) || !states.length || states.includes(f.state) || pinned.includes(f.id)),
      ),
    [firms, hideSample, states, pinned, state],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const aMin = numOrNull(minAtt);
    const aMax = numOrNull(maxAtt);
    // Revenue inputs are in $ millions.
    const rMin = numOrNull(minRev);
    const rMax = numOrNull(maxRev);
    const out = base.filter((f) => {
      const rev = revenueOf(f);
      const label = f.attorneysLabel ?? (f.attorneys === null ? "Missing" : "Estimated");
      return (
        (!fit || f.fit === fit) &&
        (!stage || f.stage === stage) &&
        (!state || state === "all" || f.state === state) &&
        inBucket(f.score, scoreBand, SCORE_BUCKETS) &&
        inBucket(f.attorneys, attBand, ATTORNEY_BUCKETS) &&
        inBucket(rev, revBand, REVENUE_BUCKETS) &&
        (aMin === null || (f.attorneys !== null && f.attorneys >= aMin)) &&
        (aMax === null || (f.attorneys !== null && f.attorneys <= aMax)) &&
        (rMin === null || (rev !== null && rev >= rMin * 1e6)) &&
        (rMax === null || (rev !== null && rev <= rMax * 1e6)) &&
        (!countLabel || label === countLabel) &&
        (!checkOnly || f.dataCheck) &&
        (!hidePlaceholder || !f.attorneysPlaceholder) &&
        (!needle || `${f.name} ${f.city} ${f.state} ${f.domain ?? ""} ${f.practiceAreas.join(" ")}`.toLowerCase().includes(needle))
      );
    });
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
        case "name":
          return a.name.localeCompare(b.name);
        case "recent":
          return (b.lastResearched ?? "").localeCompare(a.lastResearched ?? "");
        default:
          return byBest(a, b);
      }
    });
    // Firms found with "Find a firm" stay on top for this session.
    const top = pinned.map((id) => out.find((f) => f.id === id)).filter((f): f is FirmSummary => Boolean(f));
    return [...top, ...out.filter((f) => !pinned.includes(f.id))];
  }, [base, q, fit, stage, sort, profile, pinned, state, scoreBand, attBand, revBand, minAtt, maxAtt, minRev, maxRev, countLabel, checkOnly, hidePlaceholder]);

  // Counts per dropdown option, within the rows the other filters leave.
  const inState = (f: FirmSummary) => !state || state === "all" || f.state === state;
  const scoreCount = (b: Bucket) => base.filter((f) => inState(f) && inBucket(f.score, b.id, SCORE_BUCKETS)).length;
  const attCount = (b: Bucket) => base.filter((f) => inState(f) && inBucket(f.attorneys, b.id, ATTORNEY_BUCKETS)).length;
  const revCount = (b: Bucket) => base.filter((f) => inState(f) && inBucket(revenueOf(f), b.id, REVENUE_BUCKETS)).length;
  const allFirms = firms.filter((f) => !(hideSample && f.sample));
  const stateCount = (s: string) => allFirms.filter((f) => f.state === s).length;
  const scoreSpread = spread(rows.map((f) => f.score));
  const attSpread = spread(rows.map((f) => f.attorneys));
  const revSpread = spread(rows.map((f) => revenueOf(f)));
  const bandsActive = Boolean(state || scoreBand || attBand || revBand);

  const fitCount = (k: Fit) => base.filter((f) => f.fit === k).length;
  const stageCount = (k: Stage) => base.filter((f) => f.stage === k).length;
  const advancedActive = Boolean(minAtt || maxAtt || minRev || maxRev || countLabel || checkOnly || hidePlaceholder);
  const clear = () => {
    setScoreBand("");
    setAttBand("");
    setRevBand("");
    setQ("");
    setFit("");
    setStage("");
    setState("");
    setMinAtt("");
    setMaxAtt("");
    setMinRev("");
    setMaxRev("");
    setCountLabel("");
    setCheckOnly(false);
    setHidePlaceholder(false);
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
        <button
          type="button"
          className="chip"
          aria-pressed={more || advancedActive}
          aria-expanded={more}
          aria-controls="size-revenue-filters"
          onClick={() => setMore(!more)}
        >
          <SlidersHorizontal size={13} strokeWidth={1.5} aria-hidden /> More filters{advancedActive ? " · on" : ""}
        </button>
      </div>

      <div className="filter-row wrap-row band-row" role="group" aria-label="Filter by state, fit score, attorneys and revenue">
        <label className="toggle first">
          State
          <span className="select-wrap">
            <select className="select" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">{states.length ? `My focus (${states.join(", ")})` : `All states (${allFirms.length})`}</option>
              {states.length > 0 && <option value="all">All states ({allFirms.length})</option>}
              {stateOptions.map((s) => (
                <option key={s} value={s}>
                  {s} ({stateCount(s)})
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="toggle">
          Fit score
          <span className="select-wrap">
            <select className="select" value={scoreBand} onChange={(e) => setScoreBand(e.target.value)}>
              <option value="">Any score</option>
              {SCORE_BUCKETS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} ({scoreCount(b)})
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="toggle">
          Attorneys
          <span className="select-wrap">
            <select className="select" value={attBand} onChange={(e) => setAttBand(e.target.value)}>
              <option value="">Any size</option>
              {ATTORNEY_BUCKETS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} ({attCount(b)})
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="toggle">
          Est. revenue
          <span className="select-wrap">
            <select className="select" value={revBand} onChange={(e) => setRevBand(e.target.value)}>
              <option value="">Any revenue</option>
              {REVENUE_BUCKETS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} ({revCount(b)})
                </option>
              ))}
            </select>
          </span>
        </label>
        {bandsActive && (
          <button type="button" className="chip" onClick={clear}>
            Clear filters
          </button>
        )}
        <p className="range-note" aria-live="polite">
          In view: score {scoreSpread ? `${Math.round(scoreSpread[0])}–${Math.round(scoreSpread[1])}` : NO_DATA} · attorneys{" "}
          {attSpread ? `${attSpread[0]}–${attSpread[1]}` : NO_DATA} · revenue{" "}
          {revSpread ? `${money(revSpread[0])}–${money(revSpread[1])}` : NO_DATA}
        </p>
      </div>

      {more && (
        <div className="filter-row wrap-row" id="size-revenue-filters" role="group" aria-label="More filters">
          <label className="toggle first">
            Exact attorneys
            <input className="input range" type="number" min={0} inputMode="numeric" placeholder="min" value={minAtt} onChange={(e) => setMinAtt(e.target.value)} aria-label="Minimum attorneys" />
            –
            <input className="input range" type="number" min={0} inputMode="numeric" placeholder="max" value={maxAtt} onChange={(e) => setMaxAtt(e.target.value)} aria-label="Maximum attorneys" />
          </label>
          <span className="divider" aria-hidden />
          <label className="toggle first">
            Exact revenue ($M)
            <input className="input range" type="number" min={0} step={0.5} inputMode="decimal" placeholder="min" value={minRev} onChange={(e) => setMinRev(e.target.value)} aria-label="Minimum estimated revenue in millions" />
            –
            <input className="input range" type="number" min={0} step={0.5} inputMode="decimal" placeholder="max" value={maxRev} onChange={(e) => setMaxRev(e.target.value)} aria-label="Maximum estimated revenue in millions" />
          </label>
          <span className="divider" aria-hidden />
          <label className="toggle first">
            Count status
            <select className="select" value={countLabel} onChange={(e) => setCountLabel(e.target.value)}>
              <option value="">Any</option>
              {COUNT_LABELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={checkOnly} onChange={(e) => setCheckOnly(e.target.checked)} /> Needs data check
          </label>
          <label className="toggle">
            <input type="checkbox" checked={hidePlaceholder} onChange={(e) => setHidePlaceholder(e.target.checked)} /> Hide placeholder counts
          </label>
          {advancedActive && (
            <button type="button" className="chip" onClick={clear}>
              Clear all
            </button>
          )}
        </div>
      )}

      <div className="filter-row" data-tour={tour ? "filters" : undefined} role="group" aria-label="Filters">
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
          {(q || fit || stage || advancedActive) && (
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
