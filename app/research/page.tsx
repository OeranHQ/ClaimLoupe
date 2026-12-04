"use client";
import { useRef, useState, type FormEvent } from "react";
import { StudyHeader, Footer } from "../site-frame";
import "./research.css";

type Condition = "raw" | "author" | "independent";
type Row = {
  participant_key: string; case_id: string; split: string; origin: string; truth: boolean;
  condition: Condition; response: "approve" | "reject" | null; confidence: number | null;
  elapsed_s: number | null; timeout: boolean; evidence_hash: string;
  status: "assigned" | "open" | "completed" | "timeout";
  first_display_at: number | null; decided_at: number | null;
};
type Snapshot = { version: number; closed: boolean; rows: Row[] };
const arms: {id: Condition; label: string}[] = [
  {id:"raw", label:"Raw records"},
  {id:"author", label:"Author-selected evidence"},
  {id:"independent", label:"Independent reconciliation"},
];
function proportion(n: number, d: number) {
  return d ? `${Math.round(n / d * 100)}% (${n}/${d})` : "—";
}
function lockIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="4.5" y="10" width="15" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/><path d="M12 14v3"/></svg>;
}
export default function Research() {
  const [snapshot, setSnapshot] = useState<Snapshot|null>(null);
  const secret = useRef("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [alert, setAlert] = useState("");
  const [panel, setPanel] = useState<"withdraw"|"close"|null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [participant, setParticipant] = useState("");
  const [split, setSplit] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [withdrawReady, setWithdrawReady] = useState(false);

  function signOut() {
    secret.current = ""; setSnapshot(null); setMessage(""); setAlert("");
    setPanel(null); setConfirmation(""); setParticipant(""); setSplit("all"); setOrigin("all"); setWithdrawReady(false);
  }
  async function request(method = "GET", body?: object) {
    const response = await fetch("/api/research", {
      method, headers: { Authorization: "Bearer " + secret.current, ...(body ? {"Content-Type":"application/json"} : {}) },
      cache:"no-store", ...(body ? {body:JSON.stringify(body)} : {})
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        signOut(); throw new Error("Access denied. Check your coordinator key and try again.");
      }
      let reason = "";
      try {
        const payload = await response.json() as {error?: unknown};
        if (typeof payload.error === "string") reason = payload.error;
      } catch { /* A failed gateway response may be plain text. */ }
      throw new Error(reason || `The request failed (HTTP ${response.status}). Try again.`);
    }
    return response;
  }
  async function refresh(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (event) secret.current = String(new FormData(event.currentTarget).get("key") || "").trim();
    setBusy(true); setAlert(""); setMessage("");
    try {
      const data = await (await request()).json() as Snapshot;
      if (!Array.isArray(data.rows)) throw new Error("Unexpected study data. Please retry.");
      setSnapshot(data); setMessage("Study data up to date.");
    } catch (err) { setAlert(err instanceof Error ? err.message : "Unable to load the study."); }
    finally {setBusy(false);}
  }
  async function changeStudy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (panel === "withdraw" && !withdrawReady) {setWithdrawReady(true); return;}
    const closing = panel === "close";
    setBusy(true); setAlert(""); setMessage("");
    try {
      const response = await request("POST", closing ? {action:"close", confirm:confirmation} : {action:"withdraw",participantKey:participant.trim()});
      setPanel(null); setParticipant(""); setConfirmation(""); setWithdrawReady(false);
      const data = await response.json() as Snapshot;
      setSnapshot(data); setMessage(closing ? "Collection closed. The final export is ready." : "The participant’s assignments and decisions have been withdrawn.");
    } catch (err) { setAlert(err instanceof Error ? err.message : "Unable to update the study."); }
    finally {setBusy(false);}
  }
  function download() {
    if (!snapshot?.closed) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = "claimloupe-decisions.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const rows = snapshot?.rows ?? [];
  const selected = rows.filter(row => (split === "all" || row.split === split) && (origin === "all" || row.origin === origin));
  return <div className="coordinator">
    <StudyHeader page="research"/>
    <main id="main" className="co-main">
      <div className="co-intro"><div><p className="co-eyebrow">Research workspace</p><h1>Study coordinator</h1><p>Inspect demo assignments, review outcomes, and collection controls.</p></div>
      {snapshot && <div className="co-tools"><span className="co-status">{snapshot.closed ? "Collection closed" : "Collection open"}</span><button className="co-secondary" onClick={signOut} disabled={busy}>Lock workspace</button></div>}</div>
      {!!alert && <p role="alert" className="co-error">{alert}</p>}
      {snapshot ? <>
        <div className="co-controls"><div className="co-section-heading"><h2>Collection overview</h2><span role="status">{message}</span></div><button className="co-secondary" onClick={()=>refresh()} disabled={busy}>{busy ? "Updating…" : "Refresh data"}</button></div>
        <div className="co-metrics">{[
          ["Participants", new Set(rows.map(r=>r.participant_key)).size],
          ["Assigned reviews", rows.length],
          ["Completed reviews", rows.filter(r=>r.status==="completed").length],
          ["Timeouts", rows.filter(r=>r.timeout).length],
        ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
        <section className="co-section"><h2>Evidence conditions</h2><p>False approvals count incorrect reports approved out of all incorrect reports assigned. Coverage counts completed reviews out of all assignments.</p>
          <div className="co-filters"><label>Case split<select value={split} onChange={e=>setSplit(e.target.value)}><option value="all">All splits</option><option value="development">Development</option><option value="held-out">Held-out</option></select></label>
          <label>Report origin<select value={origin} onChange={e=>setOrigin(e.target.value)}><option value="all">All origins</option><option value="correct">Correct report</option><option value="natural">Natural error</option><option value="seeded">Seeded error</option></select></label></div>
          <div className="co-scroll" tabIndex={0} role="region" aria-label="Evidence condition results"><table><thead><tr>{["Condition","Assigned","False approvals","False rejections","Timeouts","Unresolved","Coverage"].map(s=><th key={s} scope="col">{s}</th>)}</tr></thead>
          <tbody>{arms.map(arm=>{
            const group=selected.filter(r=>r.condition===arm.id), wrong=group.filter(r=>!r.truth), right=group.filter(r=>r.truth);
            const completed=group.filter(r=>r.status==="completed").length;
            return <tr key={arm.id}><th scope="row">{arm.label}</th><td>{group.length}</td><td>{proportion(wrong.filter(r=>r.response==="approve").length,wrong.length)}</td><td>{proportion(right.filter(r=>r.response==="reject").length,right.length)}</td><td>{group.filter(r=>r.timeout).length}</td><td>{group.length-completed}</td><td>{proportion(completed,group.length)}</td></tr>;
          })}</tbody></table></div>
          <p className="co-note">{selected.length ? "Unresolved includes unopened, open and timed-out assignments. A dash indicates a zero denominator." : rows.length ? "No assignments match these filters." : "No assignments have been recorded. Results appear after a participant consents."}</p>
        </section>
        <div className="co-management">
          <section className="co-box"><h2>Decisions export</h2><p>{snapshot.closed ? "Download the finalized, de-identified assignment records for the reproducible study report." : "The de-identified JSON export becomes available after the withdrawal period ends and you close collection."}</p>
          <button className="co-primary" onClick={download} disabled={!snapshot.closed}>Download JSON</button><div className="co-links"><a href="/kit/analyze.py" download>Analysis script</a><a href="/kit/data-dictionary.md" download>Data dictionary</a></div></section>
          <section className="co-box"><h2>Study administration</h2>{snapshot.closed ? <p>Collection has closed and participant records have been anonymized.</p> : <>
            <p>Process withdrawal requests before finalizing the dataset.</p>
            <div className="co-actions"><button className="co-secondary" disabled={busy} onClick={()=>{setPanel("withdraw");setWithdrawReady(false);setParticipant("");}}>Withdraw participant</button><button className="co-secondary" disabled={busy} onClick={()=>{setPanel("close");setConfirmation("");}}>Close collection</button></div>
          </>}</section>
        </div>
        {panel && !snapshot.closed && <section className="co-box co-confirm"><form onSubmit={changeStudy}>
          <h2>{panel==="withdraw" ? "Withdraw a participant" : "Close and anonymize this study"}</h2>
          {panel==="withdraw" ? <><p>{withdrawReady ? "Confirm permanent removal of all assignments and decisions for the participant below." : "Enter the participant key supplied with their withdrawal request."}</p><label>Participant key<input required autoFocus type="text" value={participant} readOnly={withdrawReady} onChange={e=>setParticipant(e.target.value)} autoComplete="off"/></label></> : <><p>Closing permanently ends participation and removes the mappings used for withdrawal. Confirm that the withdrawal period has ended.</p><label>Type CLOSE AND ANONYMIZE to confirm<input required autoFocus value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="off"/></label></>}
          <div className="co-actions"><button className="co-danger" disabled={busy || (panel==="close" ? confirmation!=="CLOSE AND ANONYMIZE" : !participant.trim())}>{panel==="close" ? "Close and anonymize" : withdrawReady ? "Confirm withdrawal" : "Review withdrawal"}</button><button type="button" className="co-secondary" disabled={busy} onClick={()=>setPanel(null)}>Cancel</button></div>
        </form></section>}
      </> : <section className="co-access"><div className="co-access-title"><div className="co-symbol">{lockIcon()}</div><h2>Coordinator access</h2><p>Enter your study key to view assignments, review outcomes, and collection controls.</p></div>
      <form onSubmit={refresh}><label htmlFor="co-key">Coordinator key</label><input id="co-key" name="key" type="password" autoComplete="off" required placeholder="Enter your key"/><button className="co-primary" disabled={busy}>{busy ? "Opening workspace…" : "Open workspace"}</button></form></section>}
    </main><div className="co-foot-wrap"><Footer/></div>
  </div>;
}
