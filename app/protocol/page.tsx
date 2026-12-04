import { ClipboardCheck, Download } from "lucide-react";
import { Footer, StudyHeader } from "../site-frame";

const downloads = [
  ["Pilot protocol", "/kit/protocol.md"],
  ["Data dictionary", "/kit/data-dictionary.md"],
  ["Analysis script", "/kit/analyze.py"],
];

export default function Protocol() {
  return (
    <div className="folio-shell">
      <StudyHeader page="protocol" />
      <main id="main" className="site-width">
        <article className="protocol-page">
          <p className="project-context">ClaimLoupe <span aria-hidden="true">/</span> Protocol v1.0</p>
          <h1>Study methods</h1>
          <p className="protocol-intro">How evidence changes human review of AI-generated operational reports.</p>
          <section>
            <h2>Research question</h2>
            <p>Can reviewers identify inaccurate reports while continuing to approve accurate ones? Each reviewer checks six distinct reports after an untimed practice example. Each timed review allows up to 180 seconds.</p>
          </section>
          <section id="conditions">
            <h2>Evidence conditions</h2>
            <p>Every condition shows the same claim, metric definition, and source records.</p>
            <dl>
              <dt id="raw">Raw records</dt><dd>Assess the report using its source table.</dd>
              <dt id="author">Author-selected rows</dt><dd>Inspect additional records selected by the report author.</dd>
              <dt id="independent">Independent totals</dt><dd>Inspect totals calculated separately from the records.</dd>
            </dl>
          </section>
          <section>
            <h2>Cases and allocation</h2>
            <p>Assignments rotate cases and evidence conditions across participants. The research protocol covers duplicate joins, refunds, date windows, and changing denominators. The public demo uses a separate synthetic corpus.</p>
          </section>
          <section>
            <h2>Measurement</h2>
            <p>The primary measure is the number of wrong reports approved divided by all assigned wrong reports in each condition. Timeouts remain unresolved. Coverage, false rejections, confidence, and review time accompany the primary result.</p>
          </section>
          <section>
            <h2>Pilot and consent</h2>
            <p>The proposed pilot targets six to eight people who regularly interpret operational reports. It will use voluntary participation and withdrawal before anonymization. The demo lets you explore how the participant and coordinator workflows operate.</p>
          </section>
          <section>
            <h2>Study kit</h2>
            <div className="downloads">
              {downloads.map(([label, href]) => <a key={href} href={href} download><Download size={16} aria-hidden="true" />{label}</a>)}
            </div>
          </section>
          <div className="project-actions"><a className="primary-link" href="/review"><ClipboardCheck size={17} aria-hidden="true" /> Start a demo review</a></div>
        </article>
        <Footer />
      </main>
    </div>
  );
}
