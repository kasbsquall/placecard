import { tell } from "../lib/trouble";
import { Component, useEffect, useState, type ReactNode } from "react";

const SLOW = 8000;

export function Laying() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => clearTimeout(timer);
  }, []);
  if (slow) {
    return (
      <main className="quiet linen">
        <div className="home-card" role="alert">
          <h1>We can't reach the table.</h1>
          <p>Check your connection. Until it opens, ask the cook before you eat.</p>
          <button type="button" className="button" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </main>
    );
  }
  return (
    <div className="quiet linen" role="status">
      <img src="/table/platter.webp" alt="" className="laying" />
      <p>Laying the table…</p>
    </div>
  );
}

export class Trouble extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    tell(error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="quiet linen">
        <div className="home-card">
          <h1>We can't show this table right now.</h1>
          <p>Don't go by an older answer. Ask the cook, or try again in a moment.</p>
          <button type="button" className="button" onClick={() => window.location.reload()}>Try again</button>
        </div>
      </main>
    );
  }
}

export function Gone() {
  return (
    <main className="quiet linen">
      <div className="home-card">
        <h1>This link doesn't open a table.</h1>
        <p>The dinner may be over, your seat may have been removed, or the link is missing a piece. Ask the cook for a new one.</p>
        <a className="button" href="/">Go to the start</a>
      </div>
    </main>
  );
}
