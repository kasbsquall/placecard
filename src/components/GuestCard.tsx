import { ClockCountdownIcon, EyeSlashIcon, MagnifyingGlassIcon, WarningDiamondIcon, WifiSlashIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { picture } from "../lib/picture";
import { byFood, clearest } from "../lib/quotes";
import { clearFor, list, timeOf } from "../lib/talk";
import type { CardView } from "../lib/types";
import { Quotes } from "./Quotes";

type Row = CardView["dishes"][number];
const rank = ({ answer }: Row) => (!answer || answer.expired ? 0 : answer.status === "found" ? 1 : answer.status === "unread" ? 2 : 3);
const old = (a: NonNullable<Row["answer"]>, avoids: string[]) =>
  a.status === "found" ? list(byFood(a.hits).map((hits) => `${hits[0].avoid} in “${clearest(hits).shown[0].quote}”`)) : a.status === "unread" ? "Not read yet" : clearFor(avoids);

/** What a screen reader hears when a dish changes, dish by dish. */
const spoken = (row: Row, avoids: string[]) =>
  `${row.name}: ${!row.answer || row.answer.expired ? "answer expired, wait for the new label" : old(row.answer, avoids)}.`;

function useNews(lines: string[]) {
  const said = useRef<string[]>(null);
  const [news, setNews] = useState("");
  const all = lines.join("\n");
  useEffect(() => {
    const now = all.split("\n");
    const fresh = said.current ? now.filter((line) => !said.current!.includes(line)) : [];
    said.current = now;
    if (fresh.length > 0) setNews(fresh.join(" "));
  }, [all]);
  return news;
}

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
              <b>{hits[0].avoid}:</b> found in <Quotes hits={hits} />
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
export function GuestCard({ card, offline, own, children }: { card: CardView; offline?: boolean; own?: boolean; children?: React.ReactNode }) {
  const [Name, DishName] = own ? (["h1", "h2"] as const) : (["h2", "h3"] as const);
  const news = useNews(card.dishes.map((row) => spoken(row, card.avoids)));
  return (
    <article className="card" aria-label={`${card.name}'s card`}>
      <header>
        <Name>{card.name}</Name>
        <p>{card.avoids.length > 0 ? `Can't eat ${list(card.avoids)}` : "Nothing listed to avoid"}</p>
      </header>
      <p className="caveat">This card checks words on labels and never says a dish is safe. Ask the cook about shared pans and knives.</p>
      {children}
      <p className="sr-only" role="status">{offline ? "" : news}</p>
      {offline && <p className="offline" role="alert"><WifiSlashIcon weight="light" size={20} aria-hidden /> <span>You're offline, so an answer may have expired without showing here. They'll come back when you reconnect.</span></p>}
      {card.dishes.length === 0 && <p>No dishes on the table yet. They'll show up here as the cook adds them.</p>}
      <ul>
        {card.dishes.toSorted((a, b) => rank(a) - rank(b)).map((row) => (
          <li key={row.id}>
            <img src={`/table/${!offline && row.answer?.expired !== false ? "covered" : picture(row)}.webp`} alt="" width={72} height={68} />
            <div>
              <DishName>{row.name}</DishName>
              {offline ? <p className="answer">Can't check while you're offline.</p> : <Answer row={row} avoids={card.avoids} />}
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}
