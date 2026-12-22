import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { explain } from "../lib/talk";

/** Every line needs its label read unless the cook says it's a plain food with nothing added. */
export function AddDish({ hostKey, onDone }: { hostKey: string; onDone: () => void }) {
  const add = useMutation(api.dishes.add);
  const [name, setName] = useState("");
  const [lines, setLines] = useState("");
  const [plain, setPlain] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const names = [...new Set(lines.split("\n").map((l) => l.trim()).filter(Boolean))];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await add({ hostKey, name, ingredients: names.map((n) => ({ name: n, ...(plain.includes(n) ? { text: n } : {}) })) });
      onDone();
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }

  return (
    <form className="add" onSubmit={submit}>
      <label className="field">Dish <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus placeholder="Lemon potatoes" /></label>
      <label className="field">Ingredients, one per line
        <textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={5} required placeholder={"potatoes\nlemon\nstock cube"} />
      </label>
      {names.length > 0 && (
        <fieldset className="plain">
          <legend>Tick the plain foods, like a lemon or salt with nothing added. The rest wait for their label.</legend>
          {names.map((n) => (
            <label key={n}><input type="checkbox" checked={plain.includes(n)} onChange={() => setPlain(plain.includes(n) ? plain.filter((p) => p !== n) : [...plain, n])} /> {n}</label>
          ))}
        </fieldset>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="button" disabled={busy || !name.trim() || names.length === 0}>{busy ? "Adding…" : "Put it on the table"}</button>
    </form>
  );
}
