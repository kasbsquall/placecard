const ART = ["chicken", "beans", "salad", "gravy", "tart"];
/** A new dish borrows a picture only when it's that very dish. A photo with croutons in it would say something about the food. */
export const picture = ({ art, name }: { art: string; name: string }) =>
  ART.includes(art) ? art
    : /^caesar salad$/i.test(name.trim()) ? "salad"
    : /^roast(ed)? chicken$/i.test(name.trim()) ? "chicken"
    : /^green beans$/i.test(name.trim()) ? "beans"
    : /^(mushroom )?gravy$/i.test(name.trim()) ? "gravy"
    : "platter";
