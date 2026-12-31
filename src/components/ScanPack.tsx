import { useAction, useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { play } from "../lib/sound";
import { explain } from "../lib/talk";
import type { Table } from "../lib/types";
import { Barcode } from "./Barcode";

/** A real pack for anyone trying the sample without one at hand. */
const SAMPLE_PACK = { code: "0071072013618", name: "Vigo Italian style bread crumbs" };

/** Nobody has to remember they swapped something: the pack itself says it isn't the one on the table. */
export function ScanPack({ table, hostKey, onSwapped }: { table: Table; hostKey: string; onSwapped: (id: Id<"ingredients">) => void }) {
  const find = useAction(api.barcodes.find);
  const open = useMutation(api.dishes.openPack);
  const [which, setWhich] = useState<{ code: string; name: string; ids: Id<"ingredients">[] } | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(pack: { code: string; name: string }, ingredientId?: Id<"ingredients">) {
    setBusy(true);
    setError("");
    setSaid("");
    try {
      const result = await open({ hostKey, code: pack.code, ...(ingredientId ? { ingredientId } : {}) });
      if (result.kind === "swapped") {
        play("lid");
        return onSwapped(result.ingredientId);
      }
      setWhich(result.kind === "which" ? { ...pack, ids: result.ingredientIds } : null);
      if (result.kind === "same") setSaid(`${pack.name} has the same label as the one on the table. Every answer still stands.`);
    } catch (err) {
      setError(explain(err));
    }
    setBusy(false);
  }
  async function sample() {
    setBusy(true);
    setError("");
    try {
      await check(await find({ hostKey, barcode: SAMPLE_PACK.code }));
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }

  return (
    <div className="scan">
      <p>If its label isn't the one on the table, the answers for that dish expire by themselves.</p>
      {which ? (
        <>
          <p><b>{which.name}</b>. What is it for?</p>
          <ul className="scan-which">
            {table.dishes.flatMap((d) => d.ingredients.filter((i) => which.ids.includes(i.id)).map((i) => (
              <li key={i.id}><button type="button" className="text-button" disabled={busy} onClick={() => void check(which, i.id)}>{i.name}</button> <span className="hint">in {d.name}</span></li>
            )))}
          </ul>
        </>
      ) : (
        <>
          <Barcode hostKey={hostKey} label="Its barcode" go="Check this pack" onLook={setBusy} onFound={(pack) => void check(pack)} />
          {table.sample && <button type="button" className="text-button" disabled={busy} onClick={() => void sample()}>No pack near you? Open {SAMPLE_PACK.name}</button>}
        </>
      )}
      {said && <p role="status">{said}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
