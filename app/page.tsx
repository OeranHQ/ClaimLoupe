import { BookOpen, ClipboardCheck } from "lucide-react";
import { EvidenceWorkbench } from "./evidence-workbench";
import { Footer, StudyHeader } from "./site-frame";

export default function Home() {
  return (
    <div className="folio-shell">
      <StudyHeader page="overview" />
      <main id="main" className="site-width">
        <section className="study-hero" aria-labelledby="project-title">
          <div className="hero-copy">
            <p className="project-context">Oeran Research <span aria-hidden="true">/</span> AI report evaluation</p>
            <h1 id="project-title">Does the evidence <em>support</em> the claim?</h1>
            <p className="hero-description">A booking report can cite real records and still get the numbers wrong. Compare what a reviewer can see when the evidence changes.</p>
            <div className="project-actions">
              <a className="primary-link" href="#evidence">Inspect the evidence</a>
              <a className="text-link" href="/review">Try a review session</a>
            </div>
          </div>
          <aside className="report-preview" aria-labelledby="preview-title">
            <div className="preview-header">
              <h2 id="preview-title">Example report</h2>
              <span>SYNTHETIC</span>
            </div>
            <p>Share of paid bookings from repeat customers in June</p>
            <dl className="preview-comparison">
              <div><dt>Reported share</dt><dd>60<span>%</span></dd></div>
              <div><dt>Reconciled share</dt><dd>50<span>%</span></dd></div>
            </dl>
            <dl className="preview-detail">
              <div><dt>Repeat bookings</dt><dd>3</dd></div>
              <div><dt>All paid bookings</dt><dd>6</dd></div>
            </dl>
          </aside>
        </section>
        <EvidenceWorkbench />
        <section className="session-section" aria-labelledby="session-title">
          <div>
            <h2 id="session-title">Inside a review session</h2>
            <p>Start with an untimed example, then assess six reports. You get three minutes per report to choose a verdict and record your confidence.</p>
            <div className="project-actions">
              <a className="primary-link" href="/review"><ClipboardCheck size={17} aria-hidden="true" /> Start a demo review</a>
              <a className="text-link with-icon" href="/protocol"><BookOpen size={17} aria-hidden="true" /> Read the protocol</a>
            </div>
          </div>
          <div className="study-note">
            <h3>What the study measures</h3>
            <p>Whether independent totals help reviewers catch more errors while preserving correct approvals and completion rates. The public demo uses synthetic examples. Human results are pending.</p>
          </div>
        </section>
        <Footer />
      </main>
    </div>
  );
}
