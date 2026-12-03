"use client";

// Home page, in the editorial rhythm: hero → the problem → how it works (diagram)
// → data layers → human in the loop (index)
// → common questions → closing call to action.
import Link from "next/link";
import type { CSSProperties } from "react";
import { SiteFooter, SiteHeader } from "../site-chrome";
import { Label, Reveal } from "../ui";
import { PlaybackControls, useDemo } from "./demo";

export function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Problem />
        <HowItWorks />
        <DataLayers />
        <HumanInTheLoop />
        <Questions />
        <Closing />
      </main>
      <SiteFooter />
    </>
  );
}

const rise = (i: number) => ({ "data-rise": "", style: { "--i": i } as CSSProperties });

function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap">
        <div {...rise(0)}>
          <Label grey>Research for TrueGrit Capital × VIMANA</Label>
        </div>
        <h1 id="hero-title" className="display" {...rise(1)}>
          Firm research
          <br />
          you can check.
        </h1>
        <p className="lead" {...rise(2)}>
          An AI research agent finds insurance-defense firms across Florida, Georgia, the Carolinas and Virginia, reads their websites, checks public records
          and scores each one against TrueGrit&apos;s criteria. Your team reviews every result.
        </p>
        <div className="hero-actions" {...rise(3)}>
          <Link href="/app" className="text-link">
            Open the workspace <span className="glyph" aria-hidden>→</span>
          </Link>
          <a href="#how-it-works" className="quiet-link">
            <span className="glyph" aria-hidden>▷</span> See how it works
          </a>
        </div>
      </div>
    </section>
  );
}

const PROBLEMS = [
  {
    title: "Search results lean plaintiff",
    text: "Google Maps surfaces personal-injury firms first. Defense firms that work for insurers are harder to find and easy to miss.",
  },
  {
    title: "Size and revenue are hidden",
    text: "Few firms publish attorney counts or revenue, so analysts piece size together from partial clues on many pages.",
  },
  {
    title: "Every claim needs a source",
    text: "A sponsor can't act on a summary. Each fact has to trace back to a web page or a public record someone can check.",
  },
];

function Problem() {
  return (
    <section className="section centered" aria-labelledby="problem-title">
      <div className="wrap">
        <Reveal>
          <Label>The problem</Label>
          <h2 id="problem-title" className="h2">
            Finding the right firm
            <br />
            takes weeks of reading.
          </h2>
          <p className="lead">
            The firms exist, but the signal is buried in websites, registries and search results that favour the other side of
            the courtroom.
          </p>
        </Reveal>
        <div className="ruled-cols">
          {PROBLEMS.map((p, i) => (
            <Reveal key={p.title} i={i + 1}>
              <span className="index">{String(i + 1).padStart(2, "0")}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: "Discover",
    short: "Maps, Sunbiz, USAspending",
    text: "Search Google Maps across target cities in five Southeast states, add Florida's Sunbiz registry and USAspending.gov, then drop duplicates and firms already on file.",
  },
  {
    title: "Read and classify",
    short: "Up to eight pages per site",
    text: "Read each firm's website. OpenAI classifies practice areas, defense versus plaintiff, civil versus criminal, carriers and size.",
  },
  {
    title: "Score",
    short: "Keyword scorecard and fit model",
    text: "Apply the sponsor's insurance keyword scorecard and a 100-point fit model. Mainly plaintiff or criminal firms are rated Low whatever their score.",
  },
  {
    title: "Review",
    short: "A person decides",
    text: "High and moderate fits get deeper research and join the review queue. A person checks the evidence and records a decision.",
  },
];

function HowItWorks() {
  // Frames 0–3 light one stage each; frame 4 is the finished run.
  const [demoRef, demo] = useDemo(5, (s) => (s === 0 ? 1600 : 1900));
  const active = Math.min(demo.step, 3);
  const finished = demo.step === 4;
  return (
    <section className="section split-section" id="how-it-works" aria-labelledby="how-title">
      <div className="wrap split-visual">
        <Reveal>
          <Label>How it works</Label>
          <h2 id="how-title" className="h2">
            From a map search
            <br />
            to a reviewed shortlist.
          </h2>
          <p className="lead">One n8n workflow with 71 steps runs end to end and writes everything to a Google Sheet that people review.</p>
          <ol className="step-list">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <button type="button" aria-current={!finished && i === active ? "step" : undefined} onClick={() => demo.jump(i)}>
                  <span className="index">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <b>{s.title}</b>
                    <span className="text">{s.text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal i={1}>
          <figure style={{ margin: 0 }} aria-labelledby="how-caption">
            <div className="scene" ref={demoRef}>
              <div className="scene-bar">
                <span className="title">
                  <span className="live-dot" aria-hidden /> Research workflow · 71 steps in n8n
                </span>
                <PlaybackControls demo={demo} name="workflow diagram" />
              </div>
              <div className="sources" aria-label="Sources">
                <span>Google Maps</span>
                <span>Firm websites</span>
                <span>Florida Sunbiz</span>
                <span>USAspending.gov</span>
              </div>
              <div className="feed" aria-hidden />
              <ol className="pipeline" aria-label="Workflow stages">
                {STEPS.map((s, i) => {
                  const lit = finished || i < demo.step;
                  const on = !finished && i === demo.step;
                  return (
                    <li key={s.title} className={`pnode${i === 2 ? " core" : ""}${on ? " on" : ""}${lit ? " lit done" : ""}`} aria-current={on ? "step" : undefined}>
                      <span className="index">{String(i + 1).padStart(2, "0")}</span>
                      <b>{s.title}</b>
                      <small>{s.short}</small>
                    </li>
                  );
                })}
              </ol>
              <div className="slow-path" aria-hidden>
                <span className="arc" style={{ left: "37.5%", width: "50%" }} />
                <span className="why" style={{ left: "42%" }}>
                  Too little evidence: read again
                </span>
              </div>
              <div className="scene-out">
                <span>
                  Writes to <b>Company_Leads, AI_Analysis, Source_Log, Review_Queue</b>
                </span>
                <span>{finished ? "✓ Run complete" : `Stage ${active + 1} of 4`}</span>
              </div>
            </div>
            <figcaption id="how-caption" className="scene-caption">
              Each run moves firms through four stages. Firms with too little evidence are rated Insufficient information and go
              back for another read instead of being scored as zero.
            </figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

function DataLayers() {
  return (
    <section className="section split-section" id="data" aria-labelledby="data-title" style={{ borderBottom: "1px solid var(--line)" }}>
      <div className="wrap split-even">
        <Reveal>
          <Label>Data layers</Label>
          <h2 id="data-title" className="h2">
            Public records first,
            <br />
            AI on top.
          </h2>
          <p className="lead">
            The base layer is what anyone can check. The signal layer is what the AI reads into it, and every field is labelled
            Verified, Estimated or Missing.
          </p>
          <details className="disclosure" style={{ marginTop: 22, borderTop: "1px solid var(--line)" }}>
            <summary>
              How does each review improve the next run? <span className="plus" aria-hidden />
            </summary>
            <div className="body">
              Reviewers correct fields such as attorney counts. The next run picks up those corrections and rescores the firm, so
              the shortlist improves with use.
              <div className="loop-row" aria-label="Run, score, review, correct, re-run">
                {["Run", "Score", "Review", "Correct", "Re-run"].map((l, i) => (
                  <span key={l} style={{ display: "contents" }}>
                    {i > 0 && (
                      <span className="glyph" aria-hidden>
                        →
                      </span>
                    )}
                    <span>{l}</span>
                  </span>
                ))}
              </div>
            </div>
          </details>
        </Reveal>
        <Reveal i={1}>
          <ol className="ledger">
            <li>
              <span className="key">
                <span className="index">01</span>Base layer
              </span>
              <div>
                <h3>Listings, websites and registries</h3>
                <p>Where a firm is, what it says about itself, and whether the state and federal government have it on file.</p>
                <div className="chips">
                  {["Google Maps (SerpApi, Apify)", "Firm websites", "Florida Sunbiz", "USAspending.gov"].map((x) => (
                    <span key={x} className="chip-tag">
                      {x}
                    </span>
                  ))}
                </div>
              </div>
            </li>
            <li>
              <span className="key">
                <span className="index">02</span>Signal layer
              </span>
              <div>
                <h3>Classification, scorecard and signals</h3>
                <p>What the firm practises, which side it represents, and any sourced sign of growth, succession or change.</p>
                <div className="chips">
                  {["OpenAI classification", "Insurance keyword scorecard v2.3", "Leadership and succession signals"].map((x) => (
                    <span key={x} className="chip-tag focus">
                      {x}
                    </span>
                  ))}
                </div>
              </div>
            </li>
            <li>
              <span className="key">
                <span className="index">03</span>Validation layer
              </span>
              <div>
                <h3>Attorney counts and revenue, checked</h3>
                <p>
                  Each firm&apos;s attorney roster is matched against Bar records and lawyer directories and labelled Verified,
                  Partially verified, Estimated or Missing. Revenue is modeled as a low, base and high range from that count.
                </p>
                <div className="chips">
                  {["Firm attorney rosters", "State Bar records", "Avvo, Martindale, Justia", "Reviewer overrides"].map((x) => (
                    <span key={x} className="chip-tag">
                      {x}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          </ol>
        </Reveal>
      </div>
    </section>
  );
}

const INDEX = [
  {
    href: "/about#principles",
    cat: "Principles",
    meta: "5 rules",
    title: "Five principles behind every score",
    note: "Evidence first, missing is not negative, hard gates before scores, provisional weights, people decide.",
  },
  {
    href: "/about#methodology",
    cat: "Methodology",
    meta: "Live settings",
    title: "What the workflow searches and how it scores",
    note: "Cities, search phrases, the 100-point fit model and the sponsor's keyword scorecard, read from the workflow.",
  },
  {
    href: "/about#limits",
    cat: "Known limits",
    meta: "4 notes",
    title: "What to keep in mind when reading a score",
    note: "Search bias, scraper limits, and which figures are estimates rather than verified facts.",
  },
];

function HumanInTheLoop() {
  return (
    <section className="section editorial" aria-labelledby="hitl-title">
      <div className="wrap">
        <Reveal className="index-head">
          <div>
            <Label>Human in the loop</Label>
            <h2 id="hitl-title" className="h2">
              AI researches.
              <br />
              People decide.
            </h2>
          </div>
          <Link href="/about" className="text-link">
            About the project <span className="glyph" aria-hidden>→</span>
          </Link>
        </Reveal>
        <ol className="editorial-index">
          {INDEX.map((e, i) => (
            <Reveal as="li" key={e.href} i={i}>
              <Link href={e.href}>
                <span className="cat">
                  {e.cat}
                  <span>{e.meta}</span>
                </span>
                <span className="title">{e.title}</span>
                <span className="blurb">{e.note}</span>
                <span className="glyph" aria-hidden>
                  →
                </span>
              </Link>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Does a high score mean a firm is for sale?",
    a: "No. Lodestar does research only. A high score means a firm is worth a person's time, not that it is for sale or approved for outreach. A named reviewer records every decision.",
  },
  {
    q: "Where does the data come from?",
    a: "Google Maps listings (through SerpApi and Apify), each firm's own website and attorney roster, lawyer directories, state Bar records, Florida's Sunbiz registry and USAspending.gov. Every verified claim links to the page or record it came from.",
  },
  {
    q: "What happens when information is missing?",
    a: "That part of the score is left out rather than counted as zero, and the score says how much of the model it covers. Firms with too little evidence are rated Insufficient information.",
  },
  {
    q: "How are attorney counts and revenue worked out?",
    a: "Attorneys are counted name by name from the firm's roster, then checked against Bar records and lawyer directories. Each count is labelled Verified (two sources agree), Partially verified (one reliable source), Estimated or Missing. Revenue is modeled as attorneys × revenue per attorney ($225K / $325K / $450K for insurance-defense firms), shown as a low–high range next to the sponsor's $300K–$500K rule of thumb, unless a source reports revenue directly.",
  },
  {
    q: "Why do so few strong fits appear in each run?",
    a: "Google Maps returns mostly plaintiff personal-injury firms, and plaintiff or criminal firms are rated Low whatever their score. That is why the agent screens hundreds of firms to surface a short list worth a reviewer's time.",
  },
];

function Questions() {
  return (
    <section className="section faq-section" aria-labelledby="faq-title">
      <div className="wrap split-faq">
        <Reveal>
          <Label>Common questions</Label>
          <h2 id="faq-title" className="h2">
            Before you read
            <br />a score.
          </h2>
        </Reveal>
        <Reveal i={1} className="faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q} <span className="plus" aria-hidden />
              </summary>
              <div className="answer">
                <p>{f.a}</p>
              </div>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="closing" aria-labelledby="cta-title">
      <div className="wrap">
        <Reveal>
          <h2 id="cta-title">
            Open the workspace
            <br />
            and review the shortlist.
          </h2>
          <p className="lead">
            Built with TrueGrit Capital and VIMANA. Scoring follows sponsor criteria v2.3.
          </p>
        </Reveal>
        <Reveal i={1} className="cta">
          <Link href="/app" className="button">
            Open the workspace <span className="glyph" aria-hidden>→</span>
          </Link>
          <span className="meta">Research only. A person makes every call.</span>
        </Reveal>
      </div>
    </section>
  );
}
