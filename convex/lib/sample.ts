/** The sample dinner. Its products and labels are made up, and the page says so. */
export const SAMPLE_GUESTS = [
  { name: "Maya", avoids: ["sesame", "milk"] },
  { name: "Theo", avoids: ["fish"] },
  { name: "Priya", avoids: ["tree nuts"] },
  { name: "Sam", avoids: ["wheat"] },
  { name: "Jo", avoids: ["eggs"] },
];

const fresh = (...names: string[]) => names.map((name) => ({ name, text: name }));

export const SAMPLE_DISHES: { name: string; art: string; ingredients: { name: string; text?: string }[] }[] = [
  { name: "Roast chicken", art: "chicken", ingredients: fresh("whole chicken", "potatoes", "lemon", "rosemary", "olive oil", "sea salt") },
  {
    name: "Green beans",
    art: "beans",
    ingredients: [
      { name: "breadcrumbs", text: "wheat flour, water, yeast, salt" },
      ...fresh("green beans", "garlic", "olive oil"),
    ],
  },
  {
    name: "Caesar salad",
    art: "salad",
    ingredients: [
      { name: "egg-free Caesar dressing", text: "canola oil, water, vinegar, anchovy paste, garlic, black pepper" },
      { name: "parmesan", text: "parmesan cheese (milk, salt, enzymes)" },
      { name: "croutons", text: "wheat flour, canola oil, salt" },
      ...fresh("romaine lettuce", "lemon"),
    ],
  },
  {
    name: "Mushroom gravy",
    art: "gravy",
    ingredients: [
      { name: "vegetable broth", text: "water, carrots, onions, celery, sea salt" },
      ...fresh("mushrooms", "wheat flour", "thyme"),
    ],
  },
  {
    name: "Chocolate tart",
    art: "tart",
    ingredients: [{ name: "tart shell" }, { name: "dark chocolate" }, ...fresh("raspberries", "sugar")],
  },
];
