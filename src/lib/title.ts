import { useEffect } from "react";

const HOME = document.title;

/** Names the tab, so a cook with a table and a guest's card open can tell them apart. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Placecard` : HOME;
  }, [title]);
}
