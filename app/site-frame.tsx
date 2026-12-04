const source = "https://github.com/OeranHQ/ClaimLoupe";

export function StudyHeader({ page }: { page: "overview" | "protocol" | "research" }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="folio-header">
        <div className="site-width folio-navwrap">
          <div className="brand-group">
            <a href="https://oeran.in/" className="oeran-mark"><img src="/brand/oeran.svg" alt="Oeran home" width="101" height="23" /></a>
            <a className="folio-brand" href="/" aria-current={page === "overview" ? "page" : undefined}>ClaimLoupe</a>
          </div>
          <nav aria-label="Main navigation">
            <a href="/#evidence">Evidence</a>
            <a href="/review">Review</a>
            <a href="/protocol" aria-current={page === "protocol" ? "page" : undefined}>Method</a>
            <a href={source} className="source-link">View source</a>
          </nav>
        </div>
      </header>
    </>
  );
}

export function Footer() {
  return (
    <footer className="folio-footer">
      <a href="https://oeran.in/">Oeran Research</a>
      <nav aria-label="Project links">
        <a href="/protocol">Study methods</a>
        <a href="/research">Coordinator</a>
        <a href={source}>Source and setup</a>
      </nav>
    </footer>
  );
}
