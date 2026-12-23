import { ClockCountdownIcon, EyeSlashIcon, MagnifyingGlassIcon, WarningDiamondIcon, WifiSlashIcon } from "@phosphor-icons/react";
import { Fragment } from "react";
import { picture } from "../lib/picture";
import { clearFor, list, timeOf } from "../lib/talk";
import type { CardView, Hit } from "../lib/types";

type Row = CardView["dishes"][number];
const rank = ({ answer }: Row) => (!answer || answer.expired ? 0 : answer.status === "found" ? 1 : answer.status === "unread" ? 2 : 3);
const old = (a: NonNullable<Row["answer"]>, avoids: string[]) =>
  a.status === "found" ? list(a.hits.map((h) => `${h.avoid} in “${h.quote}”`)) : a.status === "unread" ? "Not read yet" : clearFor(avoids);

/** One line per food and ingredient, however many times the label names it. */
const byFood = (hits: Hit[]) => Object.values(Object.groupBy(hits, (h) => `${h.ingredientId} ${h.avoid}`)) as Hit[][];

function Answer({ row, avoids }: { row: Row; avoids: string[] }) {
  const { answer, lastSwap } = row;
  if (!answer || answer.expired) {
    return (
      <div className="answer answer-expired">
        {answer && <p className="was"><span className="sr-only">Old answer, no longer valid: </span><s>{old(answer, avoids)}</s></p>}
        <p><ClockCountdownIcon weight="light" size={20} aria-hidden /> <span><b>Expired.</b> {lastSwap ? `The ${lastSwap.from} changed at ${timeOf(lastSwap.at)}. ` : ""}Wait for the new label.</span></p>
      </div>
    );
  }
  if (answer.status === "found") {
    return (
      <div className="answer answer-found">
        {byFood(answer.hits).map((hits) => (
          <p key={hits[0].ingredientId + hits[0].avoid}>
            <WarningDiamondIcon weight="light" size={20} aria-hidden />
            <span>
              <b>{hits[0].avoid}:</b> found in {hits.map((h, i) => <Fragment key={h.start}>{i > 0 && " and "}<q>{h.quote}</q></Fragment>)}
              {hits.some((h) => h.source === "label" && h.quote.toLowerCase() !== h.ingredient.toLowerCase()) && ` on the ${hits[0].ingredient}`}
            </span>
          </p>
        ))}
        {answer.unread.length > 0 && <p><EyeSlashIcon weight="light" size={20} aria-hidden /> <span>Nobody has read the {list(answer.unread)}.</span></p>}
      </div>
    );
  }
  return answer.status === "unread" ? (
    <div className="answer"><p><EyeSlashIcon weight="light" size={20} aria-hidden /> <span>Can't answer yet. Nobody has read the {list(answer.unread)}.</span></p></div>
  ) : (
    <div className="answer"><p><MagnifyingGlassIcon weight="light" size={20} aria-hidden /> <span>{clearFor(avoids)}</span></p></div>
  );
}

/** One guest's own card. The dish that just changed is always at the top. */
export function GuestCard({ card, offline, children }: { card: CardView; offline?: boolean; children?: React.ReactNode }) {
  return (
    <article className="card" aria-label={`${card.name}'s card`}>
      <header>
        <h2>{card.name}</h2>
        <p>{card.avoids.length > 0 ? `Can't eat ${list(card.avoids)}` : "Nothing listed to avoid"}</p>
      </header>
      {children}
      {offline && <p className="offline" role="alert"><WifiSlashIcon weight="light" size={20} aria-hidden /> <span>You're offline, so an answer may have expired without showing here. They'll come back when you reconnect.</span></p>}
      {card.dishes.length === 0 && <p>No dishes on the table yet. They'll show up here as the cook adds them.</p>}
      <ul aria-live="polite">
        {card.dishes.toSorted((a, b) => rank(a) - rank(b)).map((row) => (
          <li key={row.id}>
            <img src={`/table/${!offline && row.answer?.expired !== false ? "covered" : picture(row)}.webp`} alt="" width={72} height={68} />
            <div>
              <h3>{row.name}</h3>
              {offline ? <p className="answer">Can't check while you're offline.</p> : <Answer row={row} avoids={card.avoids} />}
            </div>
          </li>
        ))}
      </ul>
      <footer>We only check words on labels. Nothing here says a dish is safe, and we can't know about shared pans or knives. Ask the cook.</footer>
    </article>
  );
}
