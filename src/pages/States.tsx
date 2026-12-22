export function Laying() {
  return (
    <div className="quiet linen" role="status">
      <img src="/table/platter.webp" alt="" className="laying" />
      <p>Laying the table…</p>
    </div>
  );
}

export function Gone() {
  return (
    <main className="quiet linen">
      <div className="home-card">
        <h1>This table has been cleared.</h1>
        <p>The dinner is over, or the link is missing a piece. Ask the cook to send it again.</p>
        <a className="button" href="/">Go to the start</a>
      </div>
    </main>
  );
}
