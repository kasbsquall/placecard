import { useAction, useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { count, explain } from "../lib/talk";

/** Every line needs its label read unless the cook says it's a plain food with nothing added. */
export function AddDish({ hostKey, onDone }: { hostKey: string; onDone: () => void }) {
  const add = useMutation(api.dishes.add);
  const readRecipe = useAction(api.firecrawl.readRecipe);
  const [link, setLink] = useState("");
  const [opening, setOpening] = useState(false);
  const [name, setName] = useState("");
  const [lines, setLines] = useState("");
  // The full recipe line behind each shortened name, so a note like "preferably sesame" is never lost.
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [plain, setPlain] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const names = [...new Set(lines.split("\n").map((l) => l.trim()).filter(Boolean))];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await add({ hostKey, name, ingredients: names.map((n) => ({ name: n, ...(plain.includes(n) ? { text: notes[n] ?? n } : {}) })) });
      onDone();
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }

  async function open() {
    setOpening(true);
    setError("");
    try {
      const recipe = await readRecipe({ hostKey, url: link });
      if (!name.trim()) setName(recipe.name);
      setLines(recipe.ingredients.map((i) => i.name).join("\n"));
      setNotes(Object.fromEntries(recipe.ingredients.map((i) => [i.name, i.line])));
      setPlain([]);
    } catch (err) {
      setError(explain(err));
    }
    setOpening(false);
  }

  return (
    <form className="add" onSubmit={submit}>
      <label className="field">Dish <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus readOnly={opening} placeholder="Lemon potatoes" /></label>
      <div className="recipe">
        <label className="field" htmlFor="recipe">Cooking from a web page? Paste the link</label>
        <div className="recipe-row">
          <input id="recipe" type="url" value={link} onChange={(e) => setLink(e.target.value)} maxLength={500} placeholder="https://" autoComplete="off"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (link.trim() && !opening) void open(); } }} />
          <button type="button" className="text-button" disabled={opening || !link.trim()} onClick={open}>{opening ? "Reading the page…" : "Get the ingredients"}</button>
        </div>
        {Object.keys(notes).length > 0 && <p role="status">{count(Object.keys(notes).length, "ingredient")} found. Compare them with the recipe in case one is missing.</p>}
        <p className="hint">Firecrawl opens the page and we copy its ingredient list below. Check it before you add the dish.</p>
      </div>
      <label className="field">Ingredients, one per line
        <textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={5} required readOnly={opening} placeholder={"potatoes\nlemon\nstock cube"} />
      </label>
      {names.length > 0 && (
        <fieldset className="plain">
          <legend>Tick only what comes with no label, like a lemon or a bunch of thyme. Everything else waits until you read its label.</legend>
          {names.map((n) => (
            <label key={n}><input type="checkbox" checked={plain.includes(n)} onChange={() => setPlain(plain.includes(n) ? plain.filter((p) => p !== n) : [...plain, n])} /> <span>{n}{notes[n] && notes[n] !== n && <small>{notes[n]}</small>}</span></label>
          ))}
        </fieldset>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button" disabled={busy || opening || !name.trim() || names.length === 0}>{busy ? "Adding…" : "Put it on the table"}</button>
    </form>
  );
}
