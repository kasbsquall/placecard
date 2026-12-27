import { Fragment } from "react";
import { clearest } from "../lib/quotes";
import type { Hit } from "../lib/types";

export function Quotes({ hits }: { hits: Hit[] }) {
  const { shown, more } = clearest(hits);
  return (
    <>
      {shown.map((h, i) => <Fragment key={h.start}>{i > 0 && (more > 0 ? ", " : " and ")}<q>{h.quote}</q></Fragment>)}
      {more > 0 && ` and ${more} more ${more === 1 ? "place" : "places"}`}
    </>
  );
}
