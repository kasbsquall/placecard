import { DeviceMobileIcon, CopyIcon, PlusIcon, SpeakerHighIcon, SpeakerSlashIcon } from "@phosphor-icons/react";
import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AddDish } from "../components/AddDish";
import { Dish } from "../components/Dish";
import { DishDetail } from "../components/DishDetail";
import { GuestCard } from "../components/GuestCard";
import { Note } from "../components/Note";
import { ReadLabel } from "../components/ReadLabel";
import { Sheet } from "../components/Sheet";
import { fullLink, path } from "../lib/links";
import { useMuted } from "../lib/sound";
import { count, list } from "../lib/talk";
import { Gone, Laying } from "./States";

type Open = { kind: "dish"; id: Id<"dishes"> } | { kind: "label"; id: Id<"ingredients"> } | { kind: "add" } | null;

export function TablePage({ hostKey, guestKey }: { hostKey: string; guestKey?: string }) {
  const table = useQuery(api.dinners.table, { hostKey });
  // A second, separate subscription: exactly what this guest's own phone receives.
  const card = useQuery(api.guests.card, guestKey ? { guestKey } : "skip");
  const [open, setOpen] = useState<Open>(null);
  const [only, setOnly] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [muted, toggleMuted] = useMuted();

  if (table === undefined) return <Laying />;
  if (table === null) return <Gone />;

  const dish = open?.kind === "dish" ? table.dishes.find((d) => d.id === open.id)
    : open?.kind === "label" ? table.dishes.find((d) => d.ingredients.some((i) => i.id === open.id)) : undefined;
  const ingredient = open?.kind === "label" ? dish?.ingredients.find((i) => i.id === open.id) : undefined;
  const invite = fullLink(path.join(table.inviteKey));
  const close = () => setOpen(null);

  return (
    <div className="table-page linen">
      <header className="top">
        <a className="brand" href="/">Placecard</a>
        <p>{table.title}{table.when && `, ${table.when}`}{table.sample && <span className="made-up">Made-up dinner and labels</span>}</p>
        <button type="button" className="icon-button on-linen" onClick={toggleMuted} aria-pressed={muted} aria-label="Mute sounds">
          {muted ? <SpeakerSlashIcon weight="light" size={22} /> : <SpeakerHighIcon weight="light" size={22} />}
        </button>
      </header>

      <main className="setting">
        <ul className="seats" aria-label="Guests. Choose one to see the table as they do.">
          {table.guests.map((g, i) => {
            const expired = table.dishes.filter((d) => d.answers.some((a) => a.guestId === g.id && a.expired)).length;
            return (
              <li key={g.id} style={{ "--i": Math.min(i, 7) } as React.CSSProperties}>
                <button type="button" className={`place ${expired > 0 ? "place-expired" : ""}`} aria-pressed={only === g.id} onClick={() => setOnly(only === g.id ? undefined : g.id)}>
                  <strong>{g.name}</strong>
                  <span>{g.avoids.length > 0 ? g.avoids.join(", ") : "nothing listed"}</span>
                  {expired > 0 && <em>{count(expired, "answer")} expired</em>}
                </button>
              </li>
            );
          })}
          {table.guests.length === 0 && <li className="seats-empty">No one has sat down yet. Send the invite link.</li>}
        </ul>

        <div className="dishes">
          {table.dishes.slice(0, 4).map((d, i) => <Dish key={d.id} dish={d} guests={table.guests} only={only} index={i} onOpen={() => setOpen({ kind: "dish", id: d.id })} />)}
          <Note table={table} hostKey={hostKey} onRead={(id) => setOpen({ kind: "label", id })} onAdd={() => setOpen({ kind: "add" })} />
          {table.dishes.slice(4).map((d, i) => <Dish key={d.id} dish={d} guests={table.guests} only={only} index={i + 4} onOpen={() => setOpen({ kind: "dish", id: d.id })} />)}
        </div>

        <div className="table-actions">
          {table.dishes.length > 0 && <button type="button" className="linen-button" onClick={() => setOpen({ kind: "add" })}><PlusIcon weight="light" size={20} aria-hidden /> Add a dish</button>}
          <button type="button" className="linen-button" onClick={async () => { await navigator.clipboard.writeText(invite); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            <CopyIcon weight="light" size={20} aria-hidden /> <span aria-live="polite">{copied ? "Invite link copied" : "Copy the invite link"}</span>
          </button>
        </div>
      </main>

      <aside className="beside">
        {guestKey && card ? (
          <>
            <p className="beside-line"><DeviceMobileIcon weight="light" size={20} aria-hidden /> What {card.name}'s phone shows right now. <a href={path.card(guestKey)} target="_blank" rel="noreferrer">Open it</a></p>
            <GuestCard card={card} />
          </>
        ) : (
          <div className="card invite">
            <h2>Send this to your guests</h2>
            <p>They write what they can't eat and get their own card. Guests don't see each other's cards. You see everyone's.</p>
            <p className="invite-link">{invite}</p>
            {table.guests.length > 0 && <p>At the table: {list(table.guests.map((g) => g.name))}.</p>}
          </div>
        )}
      </aside>

      {open?.kind === "add" && <Sheet title="Add a dish" onClose={close}><AddDish hostKey={hostKey} onDone={close} /></Sheet>}
      {dish && ingredient && (
        <Sheet key={ingredient.id} title={`Label for the ${ingredient.name}`} onClose={close} wide>
          <ReadLabel hostKey={hostKey} dish={dish} ingredient={ingredient} guests={table.guests} sample={table.sample} onDone={close} />
        </Sheet>
      )}
      {open?.kind === "dish" && dish && (
        <Sheet key={dish.id} title={dish.name} onClose={close}>
          <DishDetail hostKey={hostKey} dish={dish} guests={table.guests} onRead={(id) => setOpen({ kind: "label", id })} onSwapped={close} />
        </Sheet>
      )}
    </div>
  );
}
