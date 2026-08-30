"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import initSqlJs from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Code2,
  Database,
  ExternalLink,
  EyeOff,
  Gauge,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { approachSteps, questions, recognitionMap, type Question } from "./sql-data";

type Mode = "learning" | "interview";
type Status = "Not started" | "Attempted" | "Solved after solution" | "Solved with hints" | "Solved independently";
type ProgressEntry = {
  status: Status;
  attempts: number;
  hintsUsed: number;
  solutionViewed?: boolean;
  lastMistake?: string;
  solvedAt?: string;
};
type ProgressState = Record<string, ProgressEntry>;
type DraftState = Record<string, string>;
type PlanState = Record<string, Record<string, string>>;

const sqlEngine = initSqlJs({ locateFile: () => wasmUrl });
const STORAGE = {
  progress: "sql-pattern-lab-progress-v1",
  drafts: "sql-pattern-lab-drafts-v1",
  plans: "sql-pattern-lab-plans-v1",
};

const starterQuery = `-- Start by naming the grain of each stage.
WITH base AS (
  SELECT *
  FROM table_name
)
SELECT *
FROM base;`;

const planFields = [
  ["output", "Output grain", "One row per …"],
  ["tables", "Required tables", "Tables and why they are needed"],
  ["joins", "Join keys", "Keys + expected relationship"],
  ["filters", "Business filters", "Valid rows before calculation"],
  ["aggregate", "Aggregation level", "Group to one row per …"],
  ["window", "Partition / ordering", "PARTITION BY … ORDER BY …"],
  ["ties", "Ties + NULLs", "Exactly N or all ties? NULL policy?"],
  ["stages", "Proposed CTE stages", "base → totals → ranked → final"],
] as const;

const checklistItems = [
  "One output row has the required grain",
  "Every business filter is applied at the right stage",
  "Joins cannot multiply the intended metric",
  "Duplicates and NULLs are handled deliberately",
  "Ties use the required ranking behavior",
  "Window partitions and ordering match the question",
  "Date boundaries and numeric division are correct",
  "Final columns, aliases, and ordering match the request",
];

const drillItems = [
  ["Return each warehouse's three most delayed shipments.", "Top-N per group"],
  ["Find accounts that have never produced a successful payment.", "Anti-join"],
  ["Start a new visit after 30 minutes without an event.", "Sessionization"],
] as const;

function safeParse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function canonicalRow(row: unknown[]) {
  return JSON.stringify(row.map((value) => (typeof value === "number" ? Number(value.toFixed(6)) : value)));
}

function sameValue(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.0001;
  return a === b;
}

function compareResults(
  actual: { columns: string[]; values: unknown[][] },
  expected: { columns: string[]; values: unknown[][] },
  orderMatters: boolean,
) {
  const actualColumns = actual.columns.map((column) => column.toLowerCase());
  const expectedColumns = expected.columns.map((column) => column.toLowerCase());
  if (actualColumns.join("|") !== expectedColumns.join("|")) {
    return {
      ok: false,
      mistake: "Output columns",
      message: `Expected columns: ${expected.columns.join(", ")}. Received: ${actual.columns.join(", ")}.`,
    };
  }

  if (actual.values.length !== expected.values.length) {
    return {
      ok: false,
      mistake: actual.values.length > expected.values.length ? "Join multiplication / duplicates" : "Missing rows / over-filtering",
      message:
        actual.values.length > expected.values.length
          ? `The values may be close, but ${actual.values.length - expected.values.length} extra row(s) appeared. Recheck grain, joins, ties, and duplicate handling.`
          : `${expected.values.length - actual.values.length} expected row(s) are missing. Recheck filters, join direction, and boundary conditions.`,
    };
  }

  const actualRows = orderMatters ? actual.values : [...actual.values].sort((a, b) => canonicalRow(a).localeCompare(canonicalRow(b)));
  const expectedRows = orderMatters ? expected.values : [...expected.values].sort((a, b) => canonicalRow(a).localeCompare(canonicalRow(b)));
  for (let rowIndex = 0; rowIndex < expectedRows.length; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex < expectedRows[rowIndex].length; columnIndex += 1) {
      if (!sameValue(actualRows[rowIndex][columnIndex], expectedRows[rowIndex][columnIndex])) {
        return {
          ok: false,
          mistake: orderMatters ? "Values or ordering" : "Incorrect calculation",
          message: orderMatters
            ? "The row count and columns are correct, but at least one value or its position differs. Check aggregation grain, ranking order, tie-breakers, and final ORDER BY."
            : "The row count and columns are correct, but at least one value differs. Check calculations, filters, NULL handling, and aggregation grain.",
        };
      }
    }
  }
  return { ok: true, mistake: "", message: "All expected rows, columns, values, and ordering checks passed." };
}

function ResultTable({ columns, rows }: { columns: string[]; rows: unknown[][] }) {
  return (
    <div className="table-scroll" role="region" aria-label="Query result" tabIndex={0}>
      <table className="data-table">
        <thead>
          <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${rowIndex}-${canonicalRow(row)}`}>
              {row.map((value, valueIndex) => <td key={valueIndex}>{value === null ? <span className="null-pill">NULL</span> : String(value)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

export default function Home() {
  const [selectedId, setSelectedId] = useState(questions[0].id);
  const [mode, setMode] = useState<Mode>("learning");
  const [collectionFilter, setCollectionFilter] = useState("Current Practice");
  const [patternFilter, setPatternFilter] = useState("All patterns");
  const [progress, setProgress] = useState<ProgressState>({});
  const [drafts, setDrafts] = useState<DraftState>({});
  const [plans, setPlans] = useState<PlanState>({});
  const [hintCounts, setHintCounts] = useState<Record<string, number>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; title: string; message: string } | null>(null);
  const [result, setResult] = useState<{ columns: string[]; rows: unknown[][] } | null>(null);
  const [running, setRunning] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [drillIndex, setDrillIndex] = useState(0);
  const [showDrillAnswer, setShowDrillAnswer] = useState(false);
  const startedAt = useRef(0);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setProgress(safeParse(localStorage.getItem(STORAGE.progress), {}));
      setDrafts(safeParse(localStorage.getItem(STORAGE.drafts), {}));
      setPlans(safeParse(localStorage.getItem(STORAGE.plans), {}));
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE.progress, JSON.stringify(progress));
  }, [progress, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE.drafts, JSON.stringify(drafts));
  }, [drafts, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE.plans, JSON.stringify(plans));
  }, [plans, hydrated]);

  useEffect(() => {
    startedAt.current = Date.now();
    const frame = window.requestAnimationFrame(() => {
      setSeconds(0);
      setFeedback(null);
      setResult(null);
      setShowSolution(false);
    });
    const interval = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(interval);
    };
  }, [selectedId, mode]);

  const patterns = useMemo(() => ["All patterns", ...Array.from(new Set(questions.map((question) => question.pattern)))], []);
  const filteredQuestions = useMemo(
    () => questions.filter((question) =>
      (collectionFilter === "All collections" || question.collection === collectionFilter) &&
      (patternFilter === "All patterns" || question.pattern === patternFilter)),
    [collectionFilter, patternFilter],
  );
  const selected = filteredQuestions.find((question) => question.id === selectedId) ?? filteredQuestions[0] ?? questions[0];

  const updateProgress = (question: Question, passed: boolean, mistake: string) => {
    const hintsUsed = hintCounts[question.id] ?? 0;
    setProgress((current) => {
      const old = current[question.id] ?? { status: "Not started" as Status, attempts: 0, hintsUsed: 0 };
      const nextStatus: Status = passed
        ? old.solutionViewed
          ? "Solved after solution"
          : hintsUsed
            ? "Solved with hints"
            : "Solved independently"
        : "Attempted";
      return {
        ...current,
        [question.id]: {
          status: nextStatus,
          attempts: old.attempts + 1,
          hintsUsed: Math.max(old.hintsUsed, hintsUsed),
          solutionViewed: old.solutionViewed,
          lastMistake: passed ? undefined : mistake,
          solvedAt: passed ? new Date().toISOString() : old.solvedAt,
        },
      };
    });
  };

  const executeQuery = async (submit: boolean) => {
    const query = (drafts[selected.id] ?? starterQuery).trim();
    setRunning(true);
    setFeedback(null);
    setResult(null);
    try {
      const statements = query.split(";").map((part) => part.trim()).filter(Boolean);
      if (statements.length !== 1) throw new Error("Run one read-only SELECT or WITH query at a time.");
      if (/\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|replace|reindex)\b/i.test(query)) {
        throw new Error("Only read-only SELECT or WITH queries are allowed in the practice database.");
      }
      if (!/^\s*(select|with)\b/i.test(query)) throw new Error("Start with SELECT or WITH.");

      const SQL = await sqlEngine;
      const db = new SQL.Database();
      db.exec(selected.schemaSql);
      db.exec(selected.seedSql);
      const actualResult = db.exec(query)[0];
      const expectedResult = db.exec(selected.solution)[0];
      db.close();
      if (!actualResult) throw new Error("The query ran but did not return a result set.");

      const nextResult = { columns: actualResult.columns, rows: actualResult.values as unknown[][] };
      setResult(nextResult);
      if (submit) {
        const comparison = compareResults(
          { columns: actualResult.columns, values: actualResult.values as unknown[][] },
          { columns: expectedResult.columns, values: expectedResult.values as unknown[][] },
          selected.orderMatters,
        );
        updateProgress(selected, comparison.ok, comparison.mistake);
        setFeedback({
          ok: comparison.ok,
          title: comparison.ok ? "Solution accepted" : comparison.mistake,
          message: comparison.ok
            ? `${comparison.message} Solved in ${Math.floor(seconds / 60)}m ${seconds % 60}s${(hintCounts[selected.id] ?? 0) ? ` with ${hintCounts[selected.id]} hint(s)` : " independently"}.`
            : comparison.message,
        });
      } else {
        setFeedback({ ok: true, title: "Query ran successfully", message: `${actualResult.values.length} row(s) returned. Submit when you are ready for full result validation.` });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message.replace(/^Error:\s*/i, "") : "The query could not be executed.";
      if (submit) updateProgress(selected, false, "SQL syntax or dialect");
      setFeedback({ ok: false, title: "Query needs attention", message });
    } finally {
      setRunning(false);
    }
  };

  const completedCurrent = questions.filter((question) => question.collection === "Current Practice" && progress[question.id]?.status.startsWith("Solved")).length;
  const currentTotal = questions.filter((question) => question.collection === "Current Practice").length;
  const completedExpanded = questions.filter((question) => question.collection === "Expanded Library" && progress[question.id]?.status.startsWith("Solved")).length;
  const expandedTotal = questions.filter((question) => question.collection === "Expanded Library").length;
  const attempted = Object.values(progress).filter((entry) => entry.attempts > 0).length;
  const independent = Object.values(progress).filter((entry) => entry.status === "Solved independently").length;
  const totalAttempts = Object.values(progress).reduce((sum, entry) => sum + entry.attempts, 0);
  const weakPatterns = questions
    .filter((question) => progress[question.id]?.lastMistake)
    .map((question) => `${question.pattern}: ${progress[question.id].lastMistake}`)
    .slice(0, 3);

  const selectedStatus = progress[selected.id]?.status ?? "Not started";
  const hintCount = hintCounts[selected.id] ?? 0;
  const draft = drafts[selected.id] ?? starterQuery;
  const toggleSolution = () => {
    const next = !showSolution;
    setShowSolution(next);
    if (!next) return;
    setProgress((current) => {
      const old = current[selected.id] ?? { status: "Not started" as Status, attempts: 0, hintsUsed: 0 };
      return { ...current, [selected.id]: { ...old, solutionViewed: true } };
    });
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><Database aria-hidden="true" /></div>
          <div>
            <strong>SQL Pattern Lab</strong>
            <span>Think in grain. Solve in stages.</span>
          </div>
        </div>
        <div className="header-signals">
          <span className="private-badge"><ShieldCheck aria-hidden="true" /> Private workspace</span>
          <span className="autosave-dot"><i /> Autosaved on this device</span>
        </div>
      </header>

      <Tabs defaultValue="practice" className="site-tabs">
        <div className="navigation-wrap">
          <TabsList variant="line" aria-label="Main navigation" className="main-nav">
            <TabsTrigger value="practice"><Code2 /> Practice</TabsTrigger>
            <TabsTrigger value="approach"><BrainCircuit /> How to approach</TabsTrigger>
            <TabsTrigger value="patterns"><Target /> Pattern map</TabsTrigger>
            <TabsTrigger value="dashboard"><BarChart3 /> Dashboard</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="practice" className="practice-layout">
          <aside className="problem-sidebar">
            <div className="sidebar-heading">
              <div><span className="eyebrow">Practice queue</span><h1>SQL patterns</h1></div>
              <span className="count-badge">{filteredQuestions.length}</span>
            </div>
            <div className="filter-stack">
              <Select value={collectionFilter} onValueChange={setCollectionFilter}>
                <SelectTrigger className="filter-select" aria-label="Collection filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Current Practice">Current Practice</SelectItem>
                  <SelectItem value="Expanded Library">Expanded Library</SelectItem>
                  <SelectItem value="All collections">All collections</SelectItem>
                </SelectContent>
              </Select>
              <Select value={patternFilter} onValueChange={setPatternFilter}>
                <SelectTrigger className="filter-select" aria-label="Pattern filter"><SelectValue /></SelectTrigger>
                <SelectContent>{patterns.map((pattern) => <SelectItem value={pattern} key={pattern}>{pattern}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="problem-list">
              {filteredQuestions.map((question, index) => {
                const status = progress[question.id]?.status ?? "Not started";
                return (
                  <button
                    className={`problem-item ${question.id === selected.id ? "active" : ""}`}
                    key={question.id}
                    onClick={() => setSelectedId(question.id)}
                  >
                    <span className={`problem-index ${status.startsWith("Solved") ? "solved" : ""}`}>{status.startsWith("Solved") ? <Check /> : String(index + 1).padStart(2, "0")}</span>
                    <span className="problem-copy">
                      <strong>{question.title}</strong>
                      <small>{mode === "interview" ? "Pattern hidden" : question.pattern} · {question.difficulty}</small>
                    </span>
                    <ChevronRight className="item-chevron" aria-hidden="true" />
                  </button>
                );
              })}
              {!filteredQuestions.length && <div className="empty-state">No questions match these filters.</div>}
            </div>
            <div className="sidebar-progress">
              <div><span>Current Practice</span><b>{completedCurrent}/{currentTotal}</b></div>
              <Progress value={(completedCurrent / currentTotal) * 100} />
              <small>Expanded questions never reduce this percentage.</small>
            </div>
          </aside>

          <section className="workspace">
            <div className="workspace-heading">
              <div>
                <div className="question-meta">
                  <span>{selected.collection}</span><i />
                  <span>{selected.difficulty}</span><i />
                  <span className={selectedStatus.startsWith("Solved") ? "status-good" : ""}>{selectedStatus}</span>
                </div>
                <h2>{selected.title}</h2>
                {mode === "learning" || feedback?.ok || showSolution ? (
                  <p className="pattern-callout"><Sparkles /> Pattern: <strong>{selected.pattern}</strong> · Clues: {selected.clues.join(" · ")}</p>
                ) : (
                  <p className="pattern-callout hidden-pattern"><EyeOff /> Pattern hidden until you submit or reveal the solution.</p>
                )}
              </div>
              <div className="mode-control" role="group" aria-label="Practice mode">
                <button className={mode === "learning" ? "active" : ""} onClick={() => setMode("learning")}>Learning</button>
                <button className={mode === "interview" ? "active" : ""} onClick={() => setMode("interview")}>Interview</button>
              </div>
            </div>

            <div className="question-card">
              <span className="section-label">Problem statement</span>
              <p className="statement">{selected.statement}</p>
              <ul className="business-rules">{selected.businessRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
            </div>

            <div className="split-grid">
              <details className="panel" open>
                <summary><span><Database /> Sample data</span><ChevronRight /></summary>
                <div className="panel-body table-stack">
                  {selected.sampleTables.map((table) => (
                    <div key={table.name}>
                      <div className="table-name">{table.name}</div>
                      <ResultTable columns={table.columns} rows={table.rows} />
                    </div>
                  ))}
                </div>
              </details>
              <details className="panel">
                <summary><span><BrainCircuit /> Query plan</span><ChevronRight /></summary>
                <div className="panel-body plan-grid">
                  {planFields.map(([key, label, placeholder]) => (
                    <label key={key}>
                      <span>{label}</span>
                      <Input
                        value={plans[selected.id]?.[key] ?? ""}
                        placeholder={placeholder}
                        onChange={(event) => setPlans((current) => ({ ...current, [selected.id]: { ...(current[selected.id] ?? {}), [key]: event.target.value } }))}
                      />
                    </label>
                  ))}
                  <div className="recommended-plan"><Lightbulb /><div><strong>Recommended plan</strong><p>{selected.plan}</p></div></div>
                </div>
              </details>
            </div>

            <section className="editor-card">
              <div className="editor-toolbar">
                <div><span className="section-label">Query workspace</span><small>SQLite-compatible evaluator · one read-only statement</small></div>
                <div className="timer"><Clock3 /> {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</div>
              </div>
              <Textarea
                className="sql-editor"
                aria-label="SQL editor"
                spellCheck={false}
                value={draft}
                onChange={(event) => setDrafts((current) => ({ ...current, [selected.id]: event.target.value }))}
              />
              <div className="editor-actions">
                <Button variant="outline" onClick={() => executeQuery(false)} disabled={running}><Play /> Run query</Button>
                <Button className="submit-button" onClick={() => executeQuery(true)} disabled={running}>{running ? "Checking…" : "Submit solution"}<ArrowRight /></Button>
              </div>
            </section>

            {feedback && (
              <section className={`feedback-card ${feedback.ok ? "success" : "error"}`} aria-live="polite">
                <div className="feedback-icon">{feedback.ok ? <Check /> : <CircleAlert />}</div>
                <div><strong>{feedback.title}</strong><p>{feedback.message}</p></div>
              </section>
            )}
            {result && <ResultTable columns={result.columns} rows={result.rows} />}

            <div className="support-grid">
              <details className="panel hint-panel" open={mode === "learning"}>
                <summary><span><Lightbulb /> Progressive hints <em>{hintCount}/{selected.hints.length}</em></span><ChevronRight /></summary>
                <div className="panel-body">
                  {mode === "interview" ? (
                    <div className="interview-lock"><EyeOff /><p>Hints are disabled in Interview Mode. Switch to Learning Mode if you want guided support.</p></div>
                  ) : (
                    <>
                      <ol className="hint-list">
                        {selected.hints.slice(0, hintCount).map((hint, index) => <li key={hint}><span>{index + 1}</span><p>{hint}</p></li>)}
                      </ol>
                      {hintCount < selected.hints.length && (
                        <Button variant="outline" onClick={() => setHintCounts((current) => ({ ...current, [selected.id]: hintCount + 1 }))}>Reveal hint {hintCount + 1}</Button>
                      )}
                    </>
                  )}
                </div>
              </details>

              <details className="panel checklist-panel">
                <summary><span><ShieldCheck /> Pre-submit check <em>{Object.values(checked).filter(Boolean).length}/{checklistItems.length}</em></span><ChevronRight /></summary>
                <div className="panel-body check-list">
                  {checklistItems.map((item, index) => {
                    const key = `${selected.id}-${index}`;
                    return (
                      <label key={item}>
                        <Checkbox checked={checked[key] ?? false} onCheckedChange={(value) => setChecked((current) => ({ ...current, [key]: value === true }))} />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                  <small>This checklist supports judgment; it never blocks submission.</small>
                </div>
              </details>
            </div>

            <section className="solution-section">
              <div>
                <span className="section-label">Review after attempting</span>
                <h3>Compare the reasoning, not just the SQL</h3>
              </div>
              <Button variant="outline" onClick={toggleSolution}>{showSolution ? "Hide solution" : "Reveal solution"}</Button>
              {showSolution && (
                <div className="solution-content">
                  <pre><code>{selected.solution}</code></pre>
                  <div className="explanation-grid">
                    <article><span>Simple explanation</span><p>{selected.explanation}</p></article>
                    <article><span>Interview-ready explanation</span><p>{selected.interviewExplanation}</p></article>
                  </div>
                  <a href={selected.source.url} target="_blank" rel="noreferrer">Trusted concept reference: {selected.source.label}<ExternalLink /></a>
                </div>
              )}
            </section>
          </section>
        </TabsContent>

        <TabsContent value="approach" className="content-page">
          <div className="page-intro">
            <span className="eyebrow">Reusable reasoning system</span>
            <h1>Start with the result grain—not with SELECT.</h1>
            <p>Use the same eight-step loop for unfamiliar interview questions. The purpose is to remove ambiguity before syntax starts consuming attention.</p>
          </div>
          <div className="approach-rail">
            {approachSteps.map(([title, description], index) => (
              <article key={title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><h2>{title}</h2><p>{description}</p></div>
              </article>
            ))}
          </div>
          <section className="clarity-section">
            <div className="section-heading"><div><span className="eyebrow">Before writing</span><h2>Clarifications that change the query</h2></div><Gauge /></div>
            <div className="clarity-grid">
              {[
                ["Ties", "Exactly N rows, or every row tied at the Nth value?", "ROW_NUMBER returns exactly N; RANK or DENSE_RANK can return more."],
                ["Missing entities", "Should customers with no activity appear?", "This decides the driving table and often requires a LEFT JOIN or anti-join."],
                ["Date boundaries", "Is the end timestamp inclusive or exclusive?", "For timestamps, a half-open range is usually safer than 23:59:59."],
                ["Latest", "Can ordering timestamps tie?", "Without a second stable key, the selected row is nondeterministic."],
                ["Duplicates", "Are repeated rows data errors or valid events?", "Removing them blindly can hide a join or grain problem."],
                ["NULLs", "Does NULL mean unknown, absent, or not applicable?", "The meaning determines filters, comparisons, and default values."],
              ].map(([title, question, impact]) => <article key={title}><span>{title}</span><h3>{question}</h3><p>{impact}</p></article>)}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="patterns" className="content-page">
          <div className="page-intro pattern-intro">
            <span className="eyebrow">Recognition center</span>
            <h1>Translate clue words into data transformations.</h1>
            <p>A pattern is not a query to memorize. It is a repeatable change in grain, comparison, grouping, or sequence.</p>
          </div>
          <div className="recognition-table-wrap">
            <table className="recognition-table">
              <thead><tr><th>Question clues</th><th>Likely pattern</th><th>Useful SQL tools</th></tr></thead>
              <tbody>{recognitionMap.map(([clue, pattern, tools]) => <tr key={pattern}><td>{clue}</td><td>{pattern}</td><td><code>{tools}</code></td></tr>)}</tbody>
            </table>
          </div>
          <section className="drill-card">
            <div className="drill-index">Recognition drill {drillIndex + 1}/{drillItems.length}</div>
            <h2>“{drillItems[drillIndex][0]}”</h2>
            <p>Name the likely pattern before thinking about syntax.</p>
            <div className="drill-actions">
              <Button onClick={() => setShowDrillAnswer(true)} disabled={showDrillAnswer}>Reveal pattern</Button>
              <Button variant="outline" onClick={() => { setDrillIndex((drillIndex + 1) % drillItems.length); setShowDrillAnswer(false); }}>Next clue</Button>
            </div>
            {showDrillAnswer && <div className="drill-answer"><Target /> {drillItems[drillIndex][1]}</div>}
          </section>
        </TabsContent>

        <TabsContent value="dashboard" className="content-page dashboard-page">
          <div className="page-intro dashboard-intro">
            <div><span className="eyebrow">Practice intelligence</span><h1>Your progress, without mixing the libraries.</h1><p>Current Practice remains its own sequence and percentage. Expanded Library is tracked separately.</p></div>
            <div className="dashboard-emblem"><Trophy /></div>
          </div>
          <div className="metric-grid">
            <Metric label="Problems attempted" value={String(attempted)} note={`${totalAttempts} total submissions`} />
            <Metric label="Solved independently" value={String(independent)} note="No progressive hints used" />
            <Metric label="Current Practice" value={`${completedCurrent}/${currentTotal}`} note="Protected completion rate" />
            <Metric label="Expanded Library" value={`${completedExpanded}/${expandedTotal}`} note="Tracked separately" />
          </div>
          <div className="dashboard-grid">
            <section className="progress-card">
              <div className="card-heading"><div><span className="eyebrow">Completion</span><h2>Library progress</h2></div><BarChart3 /></div>
              <div className="progress-row"><div><span>Current Practice</span><b>{Math.round((completedCurrent / currentTotal) * 100)}%</b></div><Progress value={(completedCurrent / currentTotal) * 100} /></div>
              <div className="progress-row"><div><span>Expanded Library</span><b>{Math.round((completedExpanded / expandedTotal) * 100)}%</b></div><Progress value={(completedExpanded / expandedTotal) * 100} /></div>
              <div className="progress-row"><div><span>Combined Overview</span><b>{Math.round(((completedCurrent + completedExpanded) / questions.length) * 100)}%</b></div><Progress value={((completedCurrent + completedExpanded) / questions.length) * 100} /></div>
            </section>
            <section className="progress-card">
              <div className="card-heading"><div><span className="eyebrow">Mistake review</span><h2>What to revise next</h2></div><RotateCcw /></div>
              {weakPatterns.length ? <ul className="weak-list">{weakPatterns.map((item) => <li key={item}><CircleAlert />{item}</li>)}</ul> : <div className="clean-state"><Check /><p>No mistake trend yet. Submit a few problems and targeted revision cues will appear here.</p></div>}
            </section>
          </div>
          <section className="question-history">
            <div className="card-heading"><div><span className="eyebrow">Question history</span><h2>Saved locally on this device</h2></div><BookOpen /></div>
            <div className="history-list">
              {questions.map((question) => {
                const entry = progress[question.id];
                return <div key={question.id}><span className={`history-dot ${entry?.status.startsWith("Solved") ? "solved" : entry ? "attempted" : ""}`} /><div><strong>{question.title}</strong><small>{question.collection} · {question.pattern}</small></div><b>{entry?.status ?? "Not started"}</b></div>;
              })}
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </main>
  );
}
