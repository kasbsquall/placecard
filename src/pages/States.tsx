import { Component, type ReactNode } from "react";

export function Laying() {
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
