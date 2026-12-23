import { LIMITS } from "./table";

/** Checks the last digit the way a till does (EAN-8, UPC-A, EAN-13, GTIN-14), so a misread number is refused. */
export function realBarcode(value: string): string | null {
  const code = value.replace(/[\s-]/g, "");
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return null;
  const digits = [...code].map(Number).reverse();
  const sum = digits.slice(1).reduce((total, digit, i) => total + digit * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === digits[0] ? code : null;
}

type Entry = {
  product?: {
    product_name?: string;
    brands?: string;
    lang?: string;
    ingredients_text?: string;
    ingredients_text_en?: string;
    allergens_tags?: string[];
    traces_tags?: string[];
    last_modified_t?: number;
  };
};

const foods = (tags: string[] | undefined) =>
  (tags ?? []).filter((t) => t.startsWith("en:")).map((t) => t.slice(3).replace(/-/g, " ")).join(", ");

/** Only English lists, because our rules only read English. The entry's own allergen notes come along too. */
export function labelFrom({ product }: Entry): { name: string; text: string; updatedAt: number } | null {
  if (!product) return null;
  const list = (product.ingredients_text_en || (product.lang === "en" ? product.ingredients_text : "") || "").replace(/_/g, "").trim();
  if (!list) return null;
  const contains = foods(product.allergens_tags);
  const traces = foods(product.traces_tags);
  const text = [list.replace(/[.\s]*$/, "."), contains && `Contains: ${contains}.`, traces && `May contain: ${traces}.`].filter(Boolean).join("\n");
  // A list cut short could hide something, so one that doesn't fit isn't used at all.
  if (text.length > LIMITS.label) return null;
  const brand = product.brands?.split(",")[0].trim() ?? "";
  const title = product.product_name?.trim() ?? "";
  const name = title.toLowerCase().startsWith(brand.toLowerCase()) ? title : `${brand} ${title}`;
  return { name: name.trim().slice(0, 120), text, updatedAt: (product.last_modified_t ?? 0) * 1000 };
}
