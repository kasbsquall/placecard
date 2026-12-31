import { DeviceMobileIcon, EyeIcon, EyeSlashIcon, PlusIcon, SpeakerHighIcon, SpeakerSlashIcon, UserPlusIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "convex/react";
import { useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AddDish } from "../components/AddDish";
import { Confirm } from "../components/Confirm";
import { Dish } from "../components/Dish";
import { DishDetail } from "../components/DishDetail";
import { FindOne } from "../components/FindOne";
import { GuestCard } from "../components/GuestCard";
import { Invite } from "../components/Invite";
import { Note } from "../components/Note";
import { ReadLabel } from "../components/ReadLabel";
import { ScanPack } from "../components/ScanPack";
import { Sheet } from "../components/Sheet";
import { fullLink, path } from "../lib/links";
import { useOffline } from "../lib/offline";
import { useMuted } from "../lib/sound";
import { count, explain, sawIt } from "../lib/talk";
import { useTitle } from "../lib/title";
import type { CardView, Guest, Table } from "../lib/types";
import { Gone, Laying } from "./States";

type Open = { kind: "dish"; id: Id<"dishes"> } | { kind: "label"; id: Id<"ingredients"> } | { kind: "find"; id: Id<"ingredients"> } | { kind: "add" } | { kind: "scan" } | { kind: "invite" } | null;

/** A guest's card as the cook sees it, from the table's own live data. */
const cardOf = (table: Table, guest: Guest): CardView => ({
  name: guest.name,
  avoids: guest.avoids,
  title: table.title,
  when: table.when,
  dishes: table.dishes.map(({ id, name, art, lastSwap, answers }) => {
    const answer = answers.find((a) => a.guestId === guest.id);
    return { id, name, art, lastSwap, answer: answer ?? null };
  }),
});

export function TablePage({ hostKey, guestKey }: { hostKey: string; guestKey?: string }) {
  const table = useQuery(api.dinners.table, { hostKey });
  // A second, separate subscription: exactly what this guest's own phone receives.
  const card = useQuery(api.guests.card, guestKey ? { guestKey } : "skip");
  const [open, setOpen] = useState<Open>(null);
  const [only, setOnly] = useState<string>();
  const [error, setError] = useState("");
  const [muted, toggleMuted] = useMuted();
  const offline = useOffline();
  const remove = useMutation(api.guests.remove);
  const clear = useMutation(api.dinners.clear);
  const beside = useRef<HTMLElement>(null);

  const chosen = table?.guests.find((g) => g.id === only);
  // Only the sample carries a guest's key. Their card is shown live beside the table, but it never counts as seen: only the card itself, opened, does.
  const live = !!card && (!chosen || chosen.id === table?.guests[0]?.id);
  useTitle(table?.title);

  if (table === undefined) return <Laying />;
  if (table === null) return <Gone />;

  const dish = open?.kind === "dish" ? table.dishes.find((d) => d.id === open.id)
    : open?.kind === "label" ? table.dishes.find((d) => d.ingredients.some((i) => i.id === open.id)) : undefined;
  const ingredient = open?.kind === "label" ? dish?.ingredients.find((i) => i.id === open.id) : undefined;
  const invite = fullLink(path.join(table.inviteKey));
  const close = () => setOpen(null);
  const find = (id: Id<"ingredients">) => setOpen({ kind: "find", id });
  const wanted = open?.kind === "find" ? table.dishes.flatMap((d) => d.ingredients).find((i) => i.id === open.id) : undefined;
  const guest = chosen;
  const changed = table.dishes.some((d) => d.lastSwap);
  const attempt = async (work: () => Promise<unknown>) => {
    setError("");
    try {
      await work();
    } catch (err) {
      setError(explain(err));
    }
  };

  return (
    <div className="table-page linen">
      <header className="top">
        <a className="brand" href="/">Placecard</a>
        <p>{table.title}{table.when && `, ${table.when}`}{table.sample && <span className="made-up">Made-up dinner</span>}</p>
        <button type="button" className="icon-button on-linen" onClick={toggleMuted} aria-pressed={muted} aria-label="Mute sounds">
          {muted ? <SpeakerSlashIcon weight="light" size={22} /> : <SpeakerHighIcon weight="light" size={22} />}
        </button>
      </header>

      <main className="setting">
        <ul className="seats" aria-label="Guests" tabIndex={0}>
          {table.guests.map((g, i) => {
            const expired = table.dishes.filter((d) => d.answers.some((a) => a.guestId === g.id && a.expired)).length;
            const upToDate = table.dishes.every((d) => d.answers.some((a) => a.guestId === g.id && a.seen));
            const Eye = upToDate ? EyeIcon : EyeSlashIcon;
            return (
              <li key={g.id} style={{ "--i": Math.min(i, 7) } as React.CSSProperties}>
                <button type="button" className={`place ${expired > 0 ? "place-expired" : ""}`} aria-pressed={guest?.id === g.id} onClick={() => setOnly(only === g.id ? undefined : g.id)}>
                  <strong>{g.name}</strong>
                  <span>{g.avoids.length > 0 ? g.avoids.join(", ") : "nothing listed"}</span>
                  {changed && <small><Eye weight="light" size={16} aria-hidden /> {sawIt(upToDate, expired > 0)}</small>}
                  {expired > 0 && <em>{count(expired, "answer")} expired</em>}
                </button>
              </li>
            );
          })}
          {table.guests.length === 0 && <li className="seats-empty">No one has sat down yet. Send the invite link.</li>}
        </ul>
        {table.guests.length > 0 && (
          <p className="filter" aria-live="polite">
            {guest ? <>Showing {guest.name}'s answers. <button type="button" className="text-button" onClick={() => setOnly(undefined)}>Show everyone</button></> : "Choose a name to see the table their way."}
          </p>
        )}

        <div className="dishes">
          {table.dishes.slice(0, 4).map((d, i) => <Dish key={d.id} dish={d} guests={table.guests} only={guest?.id} index={i} onOpen={() => setOpen({ kind: "dish", id: d.id })} />)}
          <Note table={table} hostKey={hostKey} onRead={(id) => setOpen({ kind: "label", id })} onAdd={() => setOpen({ kind: "add" })} onFind={find} onScan={() => setOpen({ kind: "scan" })}
            onCard={guestKey ? () => beside.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) : undefined} />
          {table.dishes.slice(4).map((d, i) => <Dish key={d.id} dish={d} guests={table.guests} only={guest?.id} index={i + 4} onOpen={() => setOpen({ kind: "dish", id: d.id })} />)}
        </div>

        <div className="table-actions">
          {table.dishes.length > 0 && <button type="button" className="linen-button" onClick={() => setOpen({ kind: "add" })}><PlusIcon weight="light" size={20} aria-hidden /> Add a dish</button>}
          <button type="button" className="linen-button" onClick={() => setOpen({ kind: "invite" })}><UserPlusIcon weight="light" size={20} aria-hidden /> {table.sample ? "Take a seat yourself" : "Invite a guest"}</button>
          {!table.sample && <Confirm className="linen-button" label="Clear the table" sure="Delete this dinner for everyone" onConfirm={() => attempt(() => clear({ hostKey }))} />}
        </div>
        {error && <p className="linen-error" role="alert">{error}</p>}
      </main>

      <aside className="beside" ref={beside}>
        {guestKey && live && card ? (
          <>
            <p className="beside-line"><DeviceMobileIcon weight="light" size={20} aria-hidden /> {card.name}'s card, live. <a href={path.card(guestKey)} target="_blank" rel="noreferrer">Open it as {card.name}</a></p>
            <GuestCard card={card} offline={offline} />
          </>
        ) : guest ? (
          <GuestCard card={cardOf(table, guest)} offline={offline}>
            <Confirm key={guest.id} label={`Remove ${guest.name}`} sure={`Remove ${guest.name} and their list`} onConfirm={() => attempt(() => remove({ hostKey, guestId: guest.id }))} />
          </GuestCard>
        ) : (
          <div className="card invite">
            <h2>Invite your guests</h2>
            <p>They write what they can't eat and get their own card. Guests don't see each other's cards. You see everyone's when you choose their name.</p>
            <button type="button" className="button" onClick={() => setOpen({ kind: "invite" })}>Show the invite</button>
          </div>
        )}
      </aside>

      {open?.kind === "add" && <Sheet title="Add a dish" onClose={close}><AddDish hostKey={hostKey} onDone={close} /></Sheet>}
      {open?.kind === "scan" && <Sheet title="Scan a pack as you open it" onClose={close}><ScanPack table={table} hostKey={hostKey} onSwapped={(id) => setOpen({ kind: "label", id })} /></Sheet>}
      {open?.kind === "invite" && <Sheet title={table.sample ? "Take a seat at this table" : "Invite a guest"} onClose={close}><Invite link={invite} /></Sheet>}
      {dish && ingredient && (
        <Sheet key={`${ingredient.id}:${ingredient.swaps}`} title={`Label for the ${ingredient.name}`} onClose={close} wide>
          <ReadLabel hostKey={hostKey} dish={dish} ingredient={ingredient} guests={table.guests} sample={table.sample} onDone={close} onFind={() => find(ingredient.id)} />
        </Sheet>
      )}
      {wanted && (
        <Sheet key={`find:${wanted.id}`} title={`Find ${wanted.kind} for this table`} onClose={close} wide>
          <FindOne hostKey={hostKey} ingredientId={wanted.id} guests={table.guests} onDone={close} />
        </Sheet>
      )}
      {open?.kind === "dish" && dish && (
        <Sheet key={dish.id} title={dish.name} onClose={close}>
          <DishDetail hostKey={hostKey} dish={dish} guests={table.guests} onRead={(id) => setOpen({ kind: "label", id })} onSwapped={close} onFind={find} />
        </Sheet>
      )}
    </div>
  );
}
