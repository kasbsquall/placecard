import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type Table = NonNullable<FunctionReturnType<typeof api.dinners.table>>;
export type Dish = Table["dishes"][number];
export type Guest = Table["guests"][number];
export type Ingredient = Dish["ingredients"][number];
export type Card = NonNullable<FunctionReturnType<typeof api.guests.card>>;
/** What a card shows, whether it comes from the guest's own data or the cook's table. */
export type CardView = Omit<Card, "dishes"> & { dishes: Omit<Card["dishes"][number], "version">[] };
export type Hit = Dish["answers"][number]["hits"][number];
export type Status = Dish["answers"][number]["status"];
