import { MAJOR } from "../../convex/lib/foods";

export type Avoiding = { picked: string[]; other: string };
export const toList = ({ picked, other }: Avoiding) => [...picked, ...other.split(/[,;/&+()]|\b(?:and|or)\b/i).map((w) => w.trim()).filter(Boolean)];
export const fromList = (avoids: string[]): Avoiding => ({
  picked: avoids.filter((a) => (MAJOR as readonly string[]).includes(a)),
  other: avoids.filter((a) => !(MAJOR as readonly string[]).includes(a)).join(", "),
});
