"use client";

// Where the firm counts come from: discovered -> queued -> researched -> displayed,
// with the reasons firms are not queued or not displayed. Numbers come from the
// n8n feed, which counts the Firm Universe table and the Company_Leads sheet.
import type { Pipeline, PipelineCounts } from "@/lib/types";

const fmt = (n: number) => n.toLocaleString("en-US");

export function PipelinePanel({ pipeline, shown }: { pipeline: Pipeline; shown: number }) {
  const p = pipeline;
  const states = (Object.entries(p.byState) as [string, PipelineCounts][]).sort((a, b) => b[1].discovered - a[1].discovered);
  const excluded = Object.entries(p.excluded) as [string, number][];
  const excludedTotal = excluded.reduce((t, [, n]) => t + n, 0);
  const steps = [
    {
      label: "Discovered",
      value: p.discovered,
      caption: "Unique law firms found by Google Maps searches (SerpApi, Apify) or researched earlier.",
    },
    {
      label: "Queued for research",
      value: p.queued,
      caption: "Found, not researched yet, with a website and no personal-injury, criminal or family signal.",
    },
    {
      label: "Researched",
      value: p.researched,
      caption: "Website read, scored by the agent, attorneys counted. These are the rows in Company_Leads.",
    },
    {
      label: "Displayed",
      value: p.displayed,
      caption: `Researched firms shown in the workspace${excludedTotal ? `, after ${fmt(excludedTotal)} left off` : ""}.`,
    },
  ];
  return (
    <section className="pipeline panel" aria-labelledby="pipeline-title">
      <div className="pipeline-head">
        <h2 id="pipeline-title">Where the numbers come from</h2>
        <p>
          {fmt(p.discovered)} discovered = {fmt(p.researched)} researched + {fmt(p.queued)} queued +{" "}
          {fmt(p.skippedOffTarget + p.skippedNoWebsite)} not queued.
        </p>
      </div>
      <ol className="pipeline-steps">
        {steps.map((s) => (
          <li key={s.label}>
            <div className="label">{s.label}</div>
            <div className="value">{fmt(s.value)}</div>
            <div className="caption">{s.caption}</div>
          </li>
        ))}
      </ol>
      <div className="pipeline-notes">
        <p>
          <b>Not queued ({fmt(p.skippedOffTarget + p.skippedNoWebsite)}):</b> {fmt(p.skippedOffTarget)} tagged personal
          injury, criminal or family law by their name or Google category, and {fmt(p.skippedNoWebsite)} with no website to read.
          They stay in the Firm Universe table and can still be researched with Run a search.
        </p>
        {excludedTotal > 0 && (
          <p>
            <b>Researched but left off the list ({fmt(excludedTotal)}):</b>{" "}
            {excluded.map(([r, n]) => `${fmt(n)} ${r.toLowerCase()}`).join(", ")}. They stay in the sheet.
          </p>
        )}
        {shown !== p.displayed && (
          <p>
            The table below lists {fmt(shown)} firms; the difference from {fmt(p.displayed)} is firms researched while this
            page was open. Reload to catch up.
          </p>
        )}
      </div>
      <details className="pipeline-states">
        <summary>By state</summary>
        <div className="table-scroll">
          <table className="data">
            <thead>
              <tr>
                <th>State</th>
                <th>Discovered</th>
                <th>Queued</th>
                <th>Researched</th>
                <th>Displayed</th>
                <th>Not queued</th>
              </tr>
            </thead>
            <tbody>
              {states.map(([s, c]) => (
                <tr key={s}>
                  <td>{s}</td>
                  <td>{fmt(c.discovered)}</td>
                  <td>{fmt(c.queued)}</td>
                  <td>{fmt(c.researched)}</td>
                  <td>{fmt(c.displayed)}</td>
                  <td>{fmt(c.skippedOffTarget + c.skippedNoWebsite)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
