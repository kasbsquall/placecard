const ART = ["chicken", "beans", "salad", "gravy", "tart"];
/** A new dish borrows a picture only when its name plainly fits; otherwise it's an empty platter. */
export const picture = ({ art, name }: { art: string; name: string }) =>
  ART.includes(art) ? art
    : /salad/i.test(name) ? "salad"
    : /roast(ed)? chicken/i.test(name) ? "chicken"
    : /green beans/i.test(name) ? "beans"
    : /gravy/i.test(name) ? "gravy"
    : "platter";
