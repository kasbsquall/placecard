import { CheckIcon } from "@phosphor-icons/react";
import { MAJOR } from "../../convex/lib/foods";
import type { Avoiding } from "../lib/avoids";

export function AvoidPicker({ value, onChange }: { value: Avoiding; onChange: (v: Avoiding) => void }) {
  const toggle = (a: string) =>
    onChange({ ...value, picked: value.picked.includes(a) ? value.picked.filter((p) => p !== a) : [...value.picked, a] });
  return (
    <>
      <fieldset className="avoids">
        <legend>What can't you eat?</legend>
        {MAJOR.map((a) => (
          <label key={a}>
            <input type="checkbox" checked={value.picked.includes(a)} onChange={() => toggle(a)} />
            <span>{value.picked.includes(a) && <CheckIcon weight="light" size={18} aria-hidden />}{a}</span>
          </label>
        ))}
      </fieldset>
      <label className="field">Anything else, separated by commas
        <input value={value.other} onChange={(e) => onChange({ ...value, other: e.target.value })} maxLength={200} placeholder="mushrooms, kiwi" />
      </label>
      <p className="hint">We know other names for the nine foods above and for a few more, like corn and sulfites. For anything else we look for the word you type, so spell it the way a label would.</p>
    </>
  );
}
