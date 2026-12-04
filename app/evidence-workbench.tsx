"use client";

import { useState } from "react";

const conditions = [
  { id: "raw", name: "Raw records", description: "Start with the claim, the metric, and the source table." },
  { id: "author", name: "Author-selected rows", description: "The author cites two real repeat bookings. Check which bookings the denominator should include." },
  { id: "independent", name: "Independent totals", description: "An independent count finds three repeat bookings among six paid bookings." },
] as const;

const bookings = [
  { id: "J-012", customer: "Repeat", status: "Paid" },
  { id: "J-016", customer: "New", status: "Paid" },
  { id: "J-019", customer: "Repeat", status: "Paid" },
  { id: "J-023", customer: "New", status: "Paid" },
  { id: "J-028", customer: "Repeat", status: "Paid" },
  { id: "J-031", customer: "New", status: "Paid" },
  { id: "J-036", customer: "Repeat", status: "Refunded" },
];
const citations = ["J-012", "J-019"];

export function EvidenceWorkbench() {
  const [active, setActive] = useState<(typeof conditions)[number]>(conditions[0]);

  return (
    <section id="evidence" className="evidence-section" aria-labelledby="evidence-title">
      <div className="section-heading">
        <div>
          <h2 id="evidence-title">Compare the evidence</h2>
          <p>Each condition shows the same claim and source records.</p>
        </div>
        <label className="condition-picker">
          Evidence condition
          <select value={active.id} onChange={(event) => {
            const next = conditions.find(({ id }) => id === event.target.value);
            if (next) setActive(next);
          }}>
            {conditions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="evidence-grid">
        <div className="source-panel">
          <div className="panel-heading">
            <h3>June booking records</h3>
            <p>Count distinct paid bookings. Exclude refunded bookings.</p>
          </div>
          <table>
            <thead><tr><th scope="col">Booking</th><th scope="col">Customer</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {bookings.map(({ id, customer, status }) => (
                <tr key={id} className={active.id === "author" && citations.includes(id) ? "cited" : undefined}>
                  <th scope="row">{id}</th><td>{customer}</td><td>{status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="reading-panel">
          <div aria-live="polite" className="condition-reading">
            <h3>{active.name}</h3>
            <p>{active.description}</p>
            {active.id === "author" && <p className="evidence-value">Cited bookings <strong>{citations.join(", ")}</strong></p>}
            {active.id === "independent" && <p className="evidence-value">Repeat share <strong>3 ÷ 6 = 50%</strong></p>}
          </div>
          <details>
            <summary>Show the worked answer</summary>
            <p>The claim used five paid bookings as the denominator. The source table shows six, so the share is 3 out of 6, or 50%.</p>
          </details>
        </div>
      </div>
    </section>
  );
}
