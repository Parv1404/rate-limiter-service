import { ThemeToggle } from "../theme.jsx";

function Home() {
  return (
    <main className="home-shell">
      <header className="home-topbar">
        <a className="brand" href="/">
          <span className="brand-mark">P</span>
          <span>Pulse</span>
        </a>
        <nav className="home-nav" aria-label="Account navigation">
          <a className="text-link" href="/signin">Sign in</a>
          <a className="button button-small" href="/signup">Create account</a>
          <ThemeToggle />
        </nav>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="home-kicker">
            <span className="home-kicker-dot" />
            API traffic, made visible
          </div>
          <h1>
            Keep API traffic <em>under control.</em>
          </h1>
          <p className="home-description">
            Set clear rate limits for every client tier, then see allowed and denied requests
            update live in one focused dashboard.
          </p>
          <div className="home-actions">
            <a className="button home-primary-action" href="/signup">
              Create account <span aria-hidden="true">→</span>
            </a>
            <a className="text-link" href="/signin">Sign in</a>
          </div>
          <div className="home-highlights">
            <span>Configurable tiers</span>
            <span>Live traffic metrics</span>
          </div>
        </div>

        <div className="home-visual" role="img" aria-label="Illustration of requests being checked by the rate limiter">
          <div className="home-visual-heading">
            <span className="eyebrow">Request flow</span>
            <span className="home-visual-tag"><span />Flow preview</span>
          </div>
          <div className="home-flow">
            <div className="home-flow-node">
              <span className="home-flow-index">01</span>
              <span className="home-flow-copy"><strong>Incoming traffic</strong><small>Requests from your clients</small></span>
              <span className="home-flow-mark">↘</span>
            </div>
            <div className="home-flow-connector"><span /></div>
            <div className="home-flow-node home-flow-node-main">
              <span className="home-flow-index">02</span>
              <span className="home-flow-copy"><strong>Rate limiter</strong><small>Checked against tier limits</small></span>
              <span className="home-flow-mark">◈</span>
            </div>
            <div className="home-flow-connector"><span /></div>
            <div className="home-flow-results">
              <div><span className="home-result-dot allowed" /><span>Allowed</span></div>
              <div><span className="home-result-dot denied" /><span>Throttled</span></div>
            </div>
          </div>
          <div className="home-visual-footer">
            <span>One place to configure limits and monitor traffic.</span>
            <span className="home-visual-signal"><i /><i /><i /><i /><i /></span>
          </div>
        </div>
      </section>

      <footer className="home-footer">
        <span>Built for APIs that need predictable traffic.</span>
        <span>Developed by Parv Aggarwal</span>
      </footer>
    </main>
  );
}

export default Home;