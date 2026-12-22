import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ClockCountdownIcon, EyeSlashIcon, MagnifyingGlassIcon, WarningDiamondIcon } from "@phosphor-icons/react";
import { CLEAR, count, list } from "../lib/talk";
import type { Dish as DishData, Guest } from "../lib/types";

const ART = ["chicken", "beans", "salad", "gravy", "tart"];
/** A new dish borrows a picture only when its name plainly fits; otherwise it's an empty platter. */
const picture = ({ art, name }: DishData) =>
  ART.includes(art) ? art
    : /salad/i.test(name) ? "salad"
    : /roast(ed)? chicken/i.test(name) ? "chicken"
    : /green beans/i.test(name) ? "beans"
    : /gravy/i.test(name) ? "gravy"
    : "platter";

/** One line for the paper tag: who the dish names something for, or how far reading has got. */
function summary(dish: DishData, guests: Guest[], only?: string) {
  if (dish.onHold) return { icon: ClockCountdownIcon, tone: "expired", text: "On hold: read the new label" };
  const unread = dish.ingredients.filter((i) => i.text === null).length;
  const answers = dish.answers.filter((a) => !only || a.guestId === only);
  const named = answers.filter((a) => a.status === "found");
  if (named.length > 0) {
    const text = only
      ? list([...new Set(named[0].hits.map((h) => h.avoid))])
      : list(named.map((a) => guests.find((g) => g.id === a.guestId)?.name ?? ""));
    return { icon: WarningDiamondIcon, tone: "found", text: `${only ? "Names" : "Not for"} ${text}${unread > 0 ? `, ${count(unread, "label")} not read` : ""}` };
  }
  if (unread > 0) return { icon: EyeSlashIcon, tone: "unread", text: `${count(unread, "label")} not read` };
  return { icon: MagnifyingGlassIcon, tone: "clear", text: answers.length > 0 ? CLEAR : "No guests to check yet" };
}

export function Dish({ dish, guests, only, index, onOpen }: {
  dish: DishData; guests: Guest[]; only?: string; index: number; onOpen: () => void;
}) {
  const still = useReducedMotion();
  const { icon: Icon, tone, text } = summary(dish, guests, only);
  return (
    <button type="button" className="dish" onClick={onOpen} style={{ "--i": Math.min(index, 7) } as React.CSSProperties}>
      <span className="dish-plate">
        <img src={`/table/${picture(dish)}.webp`} alt="" width={720} height={680} />
        <AnimatePresence>
          {dish.onHold && (
            <motion.img
              key="lid"
              className="dish-lid"
              src="/table/covered.webp"
              alt=""
              initial={still ? { opacity: 0 } : { opacity: 0, y: -90, scale: 1.14, rotate: -8 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={still ? { opacity: 0 } : { opacity: 0, y: -70, scale: 1.1, rotate: 7 }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
            />
          )}
        </AnimatePresence>
      </span>
      <span className={`tag tag-${tone}`}>
        <span className="tag-name">{dish.name}</span>
        <span className="tag-line"><Icon weight="light" size={18} aria-hidden /> {text}</span>
      </span>
    </button>
  );
}
