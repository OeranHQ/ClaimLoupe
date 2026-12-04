"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Check, CircleCheck, ClipboardList, Clock3, FileText, FolderOpen, LockKeyhole, Table2, X } from "lucide-react";
import "./review.css";

type Verdict = "approve" | "reject";
type Task = {
  id: string;
  title: string;
  metric: string;
  claim: string;
  schema: string;
  condition: "raw" | "author" | "independent";
  records: Record<string, unknown>[];
  evidence: { label: string; value: string | number }[];
  startedAt: number | null;
  deadline: number | null;
};
type Study = {
  stage: "consent" | "practice" | "ready" | "review" | "complete" | "closed";
  completed: number;
  total: number;
  participantKey?: string;
  serverNow: number;
  task?: Task;
  practiceFeedback?: string;
  lastOutcome?: "recorded" | "timeout";
};
const stageNames = ["Consent", "Practice", "Review", "Finish"];
const stageIndex = { consent: 0, practice: 1, ready: 2, review: 2, complete: 3, closed: 3 };
const confidenceLabels = ["Very low", "Low", "Moderate", "High", "Very high"];

function cell(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function Records({ task }: { task: Task }) {
  const columns = Array.from(new Set(task.records.flatMap((row) => Object.keys(row))));
  return <section className="fr-card fr-records">
    <header className="fr-card-title"><Table2 size={19} /><h2>Raw records</h2><span className="fr-count">{task.records.length} rows</span></header>
    <div className="fr-table-wrap" tabIndex={0} aria-label="Scrollable source records">
      <table><caption className="fr-sr">Source records for {task.title}</caption><thead><tr>{columns.map((c) => <th key={c} scope="col">{c.replaceAll("_", " ")}</th>)}</tr></thead>
      <tbody>{task.records.map((row, i) => <tr key={i}>{columns.map((c) => <td key={c}>{cell(row[c])}</td>)}</tr>)}</tbody></table>
    </div>
  </section>;
}

export default function ReviewPage() {
  const [study, setStudy] = useState<Study | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [response, setResponse] = useState<Verdict | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(180);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const lock = useRef(false);
  const serverOffset = useRef(0);
  const expiryChecked = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const initial = useRef(true);

  const request = useCallback(async (body?: Record<string, unknown>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/study", {
        method: body ? "POST" : "GET", cache: "no-store",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await result.json().catch(() => ({})) as Study & { error?: string };
      if (!result.ok) throw new Error(typeof data.error === "string" ? data.error : "The session could not be updated. Check your connection and retry.");
      if (body?.action === "withdraw" && data.stage === "consent") {
        setStudy(null); setWithdrawn(true); setWithdrawOpen(false);
        return;
      }
      if (!(data.stage in stageIndex)) throw new Error("The session could not be loaded. Please retry.");
      serverOffset.current = data.serverNow - Date.now();
      if (data.task?.deadline) setRemaining(Math.max(0, Math.ceil((data.task.deadline - data.serverNow) / 1000)));
      setStudy(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The session could not be loaded. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => { void request(); }, [request]);
  useEffect(() => {
    if (!study) return;
    setResponse(null); setConfidence(null);
    expiryChecked.current = "";
    if (!initial.current) heading.current?.focus({ preventScroll: true });
    initial.current = false;
    window.scrollTo(0, 0);
  }, [study?.stage, study?.task?.id]); // A state refresh must preserve an unfinished answer.
  useEffect(() => {
    const task = study?.task;
    if (study?.stage !== "review" || !task?.deadline) return;
    const update = () => {
      const left = Math.max(0, Math.ceil((task.deadline! - Date.now() - serverOffset.current) / 1000));
      setRemaining(left);
      if (!left && !lock.current && expiryChecked.current !== task.id) {
        expiryChecked.current = task.id;
        void request();
      }
    };
    const interval = window.setInterval(update, 250);
    update();
    return () => window.clearInterval(interval);
  }, [study, request]);
  useEffect(() => {
    if (withdrawOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [withdrawOpen]);

  const stage = study?.stage;
  const active = stage === "review";
  const task = study?.task;
  const number = study ? study.completed + 1 : 1;
  const timedOut = active && remaining === 0;
  const progress = stage ? stageIndex[stage] : 0;
  const title = withdrawn ? "Session withdrawn" : !study ? "Reviewer session" :
    stage === "closed" ? "The study has closed" : stage === "consent" ? "Before you begin" : stage === "practice" ? "Practice review" :
    active ? task?.title || "Review the report" : stage === "complete" ? "Review complete" : "Ready for your next report?";
  const description = withdrawn ? "Your study records have been removed." : !study ? "" :
    stage === "closed" ? "The coordinator has closed enrollment and ended data collection." : stage === "consent" ? "Decide whether each report’s claim is supported by the booking records." :
    stage === "practice" ? "Try the review tools at your own pace. This example is excluded from the study results." :
    active ? "Check the report against the metric definition and the available records." :
    stage === "complete" ? "Thank you for taking part. Keep the withdrawal code below if you may want your decisions removed before anonymization." :
    "Open the report when you are ready. Your three-minute timer starts when the report opens.";

  return <main className="fr-page">
    <header className={active ? "fr-top fr-top-timed" : "fr-top"}><div className="fr-top-in">
      <a className="fr-brand" href="/" aria-label="Folio study home"><img className="fr-brandmark" src="/favicon.svg" alt=""/>Folio</a>
      <span className="fr-divider"/><span className="fr-workspace">Reviewer workspace</span>
      {active ? <div className={"fr-clock" + (remaining <= 30 ? " urgent" : "")}><Clock3 size={20}/><span role="timer" aria-label="Time remaining">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span></div> : <a className="fr-home" href="/">Study overview</a>}
    </div></header>
    <div className="fr-shell">
      {!withdrawn && stage !== "closed" && <nav aria-label="Session progress" className="fr-steps"><ol>{stageNames.map((s, i) => <li key={s} className={i < progress ? "done" : i === progress ? "current" : ""} aria-current={i === progress ? "step" : undefined}><span className="fr-step-bullet">{i < progress ? <Check size={12}/> : i + 1}</span>{s}</li>)}</ol></nav>}
      <div className="fr-intro">
        <div><div className="fr-label">{active || stage === "ready" ? `Report ${number} of ${study?.total}` : stage === "practice" ? "Untimed example" : "Report review study"}</div><h1 ref={heading} tabIndex={-1}>{title}</h1>{description && <p>{description}</p>}</div>
        {active && <span className="fr-sr" role="status">{remaining === 0 ? "Time elapsed" : remaining <= 30 ? "Less than thirty seconds remain." : ""}</span>}
      </div>
      {error && <div className="fr-error" role="alert">{error} <button type="button" disabled={busy} onClick={() => void request()}>Reload session</button></div>}
      {!study && !withdrawn && !error && <p role="status">Opening your session…</p>}
      {(withdrawn || stage === "closed") && <a href="/" className="fr-primary">Return to overview</a>}
      {study && stage === "consent" && <div className="fr-consent-grid">
        <section className="fr-card fr-consent">
          <header className="fr-card-title"><ClipboardList size={20}/><h2>Participant consent</h2></header>
          <div className="fr-content">
            <h3>What you’ll do</h3><p>Complete one practice review, then judge six synthetic operational reports. Each timed report allows up to three minutes. Choose approve or reject and record how confident you are.</p>
            <h3>How your decisions are used</h3><p>This pilot studies how evidence affects review quality. We record the case and evidence shown, your decision, confidence, timing and any timeout under a random participant ID. De-identified decisions may be analyzed and released for research.</p>
            <h3>Your choice</h3><p>Participation is voluntary. You can leave between reports and resume in this browser. Closing a timed report leaves its timer running. Before the coordinator closes and anonymizes the study, choose Withdraw in this browser or give the coordinator your withdrawal code to request removal.</p>
            <label className="fr-check"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/><span>I understand the study and consent to the collection, analysis and release of my de-identified decisions.</span></label>
            <button type="button" className="fr-primary" disabled={!agreed || busy} onClick={()=>void request({ action:"consent", consent:true })}>Begin practice</button>
          </div>
        </section>
        <aside className="fr-side-note"><BookOpen size={27}/><h2>Session guide</h2><dl><dt>Practice</dt><dd>One untimed example</dd><dt>Assigned reviews</dt><dd>6 reports</dd><dt>Time per report</dt><dd>3 minutes</dd><dt>Source material</dt><dd>Synthetic booking records</dd></dl><p><LockKeyhole size={16}/> Contact and payment details are handled separately.</p></aside>
      </div>}
      {study && task && (stage === "practice" || active) && <div className="fr-review-grid">
        <div className="fr-sources">
          <section className="fr-claim"><div className="fr-label"><FileText size={16}/>{stage === "practice" ? task.title : "Report claim"}</div><blockquote>{task.claim}</blockquote><div className="fr-metric"><h3>Metric definition</h3><p>{task.metric}</p></div></section>
          {task.condition !== "raw" && <section className="fr-card"><header className="fr-card-title"><FolderOpen size={19}/><h2>{task.condition === "author" ? "Author-selected evidence" : "Independent reconciliation"}</h2></header><dl className="fr-evidence">{task.evidence.map((item,i)=><div key={i}><dt>{item.label}</dt><dd>{cell(item.value)}</dd></div>)}</dl></section>}
          <Records task={task}/>
        </div>
        <section className="fr-card fr-decision">
          <header className="fr-card-title"><ClipboardList size={19}/><h2>Your decision</h2></header>
          <form onSubmit={e=>{e.preventDefault(); if (!response || timedOut || (active && confidence === null)) return; void request(active ? {action:"submit",caseId:task.id,response,confidence} : {action:"practice",response});}}>
            <fieldset disabled={busy || timedOut}><legend>Is the claim supported?</legend><div className="fr-choices">{(["approve","reject"] as const).map(v=><label key={v} className={response === v ? "selected" : ""}><input type="radio" name="verdict" checked={response === v} onChange={()=>setResponse(v)}/>{v === "approve" ? <Check size={16}/> : <X size={16}/>} {v === "approve" ? "Approve" : "Reject"}</label>)}</div></fieldset>
            {active && <fieldset className="fr-confidence" disabled={busy || timedOut}><legend>How confident are you?</legend><div className="fr-scale">{confidenceLabels.map((label,i)=><label key={label} title={label} className={confidence === i+1 ? "selected" : ""}><input type="radio" name="confidence" aria-label={`${i+1}, ${label}`} checked={confidence === i+1} onChange={()=>setConfidence(i+1)}/>{i+1}</label>)}</div><div className="fr-scale-ends"><span>Very low</span><span>Very high</span></div></fieldset>}
            {stage === "practice" && <p className="fr-hint">Before submitting, explain aloud which records led you to your decision. Your explanation is not recorded here.</p>}
            <button className="fr-primary" disabled={busy || !response || (active && confidence === null) || timedOut}>{timedOut ? "Time elapsed" : stage === "practice" ? "Check practice answer" : "Submit decision"}</button>
          </form>
        </section>
      </div>}
      {study && (stage === "ready" || stage === "complete") && <section className="fr-card fr-next">
        <div className="fr-status-icon">{stage === "complete" ? <CircleCheck size={28}/> : <BookOpen size={27}/>}</div>
        <div>{study.practiceFeedback && <p className="fr-feedback">{study.practiceFeedback}</p>}
        {study.lastOutcome && <p className="fr-feedback" role="status">{study.lastOutcome === "timeout" ? "Time elapsed on the last report. It was recorded as unresolved." : "Your last decision has been saved."}</p>}
        <h2>{study.completed} of {study.total} reports finished</h2><div className="fr-progress"><span style={{width: `${study.total ? (study.completed / study.total)*100 : 0}%`}}/></div>
        {stage === "ready" ? <button type="button" className="fr-primary" disabled={busy} onClick={()=>void request({action:"start",expectedOrdinal:number})}>Open report {number}</button> : <a href="/" className="fr-primary">Return to overview</a>}</div>
      </section>}
      {study?.participantKey && <footer className="fr-footer"><span>Withdrawal code <code>{study.participantKey}</code></span><button type="button" disabled={busy} onClick={()=>setWithdrawOpen(true)}>Withdraw from study</button></footer>}
    </div>
    <dialog ref={dialog} className="fr-dialog" onCancel={()=>setWithdrawOpen(false)} aria-labelledby="fr-dialog-title"><div className="fr-label">Participation</div><h2 id="fr-dialog-title">Withdraw from the study?</h2><p>Withdrawing deletes your participant record and linked decisions before anonymization. This action is permanent.</p>{error && withdrawOpen && <p role="alert">{error}</p>}<div><button className="fr-secondary" onClick={()=>setWithdrawOpen(false)} disabled={busy}>Keep session</button><button className="fr-primary" disabled={busy} onClick={()=>void request({action:"withdraw"})}>Withdraw</button></div></dialog>
  </main>;
}
