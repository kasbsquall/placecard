/** The nine major allergens US labels must name (FALCPA and the FASTER Act). */
export const MAJOR = [
  "milk", "eggs", "fish", "shellfish", "tree nuts", "peanuts", "wheat", "soy", "sesame",
] as const;
export type Major = (typeof MAJOR)[number];

// Every word also matches its plural. Shellfish covers molluscs too, which US law leaves out.
export const WORDS: Record<Major, string[]> = {
  milk: ["milk", "milk ?fat", "buttermilk", "butter", "butter ?fat", "buttercream", "cream", "creme", "creamer", "half ?(?:and|&|n) ?half", "cheese", "parmesan", "parmigiano", "reggiano", "romano", "pecorino", "mozzarella", "cheddar", "feta", "ricotta", "mascarpone", "gouda", "brie", "gruyere", "provolone", "asiago", "paneer", "kefir", "quark", "skyr", "yogurt", "yoghurt", "ghee", "whey", "casein", "caseinate", "lactose", "lactalbumin", "lactoglobulin", "curd", "custard", "dairy", "dulce de leche", "gelato", "hollandaise", "bechamel", "pesto", "nutella"],
  eggs: ["egg", "egg ?yolk", "egg ?white", "yolk", "eggnog", "albumen", "albumin", "ovalbumin", "lysozyme", "mayonnaise", "mayo", "meringue", "aioli", "hollandaise"],
  fish: ["fish", "anchov(?:y|ie)", "salmon", "tuna", "cod", "haddock", "halibut", "tilapia", "trout", "sardine", "mackerel", "herring", "kipper", "bass", "pollock", "bonito", "catfish", "swordfish", "whitefish", "monkfish", "snapper", "sole", "flounder", "grouper", "perch", "mahi", "eel", "surimi", "caviar", "roe", "dashi", "isinglass", "worcestershire"],
  shellfish: ["shell ?fish", "crustacean", "shrimp", "prawn", "crab", "crab ?meat", "lobster", "crayfish", "crawfish", "krill", "langoustine", "scampi", "surimi", "mollus[ck]", "clam", "mussel", "oyster", "scallop", "squid", "calamari", "octopus", "abalone", "cockle", "whelk"],
  "tree nuts": ["nut", "(?:cashew|pine|pecan|brazil|pistachio|macadamia|almond)nut", "almond", "cashew", "walnut", "pecan", "pistachio", "hazelnut", "filbert", "macadamia", "chestnut", "pignoli", "praline", "marzipan", "frangipane", "gianduja", "nougat", "nutella", "amaretto", "pesto"],
  peanuts: ["peanut", "ground ?nut", "arachis", "monkey nut", "beer nut", "satay"],
  wheat: ["wheat", "whole ?wheat", "wheat ?germ", "wheat ?berr(?:y|ie)", "breaded", "breading", "shortbread", "whole ?meal", "flour", "semolina", "durum", "spelt", "farro", "farina", "einkorn", "emmer", "kamut", "triticale", "couscous", "bulgh?ur", "seitan", "gluten", "bread ?crumb", "panko", "crouton", "bread", "flatbread", "sourdough", "baguette", "brioche", "pita", "naan", "matzoh?", "pasta", "noodle", "orzo", "spaghetti", "macaroni", "penne", "udon", "ramen", "pastry", "pastries", "filo", "phyllo", "graham"],
  soy: ["soy", "soya", "soja", "soy ?bean", "soya ?bean", "soy ?milk", "tofu", "tempeh", "edamame", "miso", "natto", "okara", "yuba", "tamari", "shoyu", "teriyaki", "hoisin"],
  sesame: ["sesame", "tahini", "tahina", "hummus", "houmous", "benne", "gingelly", "halvah?", "za'?atar", "gomasio", "furikake", "dukkah"],
};

/** What a label writes when it names the whole family and not the member. */
export const FAMILY: Record<Major, string[]> = {
  milk: ["milk", "dairy"], eggs: ["egg"], fish: ["fish"], shellfish: ["shell ?fish", "crustacean", "mollus[ck]"], "tree nuts": ["(?:tree ?)?nut"],
  peanuts: ["peanut"], wheat: ["wheat", "gluten"], soy: ["soy", "soya", "soy ?bean"], sesame: ["sesame"],
};

/** "Egg free", but not "egg free range" or "not egg free". */
const free = (food: string) => `(?<!\\b(?:not|never|cannot|\\w+n't) (?:\\w+ ){0,3})${food} free(?! (?:range|run|roam))`;

/** Phrases that contain a listed word but aren't that food. Hidden from that allergen only. */
export const LOOKALIKES: Partial<Record<Major, string[]>> = {
  eggs: [free("egg")],
  shellfish: [free("shellfish")],
  peanuts: [free("(?:peanut|nut)")],
  soy: [free("soy")],
  sesame: [free("sesame")],
  milk: [free("(?:dairy|milk)"), "non dairy", "(?:cocoa|cacao|shea|pumpkin seed|peanut|almond|cashew|nut|apple|sunflower seed) butter", "(?:coconut|almond|oat|rice|soy|cashew|hemp) milk(?! chocolate)", "coconut cream", "cream of tartar", "butter ?(?:beans?|lettuce)"],
  "tree nuts": [free("(?:tree ?)?nut"), "walnut creek", "tiger nuts?", "water chestnuts?", "(?:monkey|beer) nuts?"],
  wheat: [free("(?:gluten|wheat)"), "(?:rice|almond|corn|coconut|chickpea|tapioca|potato|oat|cassava|sorghum|millet|buckwheat|soy|mustard) flour", "(?:rice|glass|corn) (?:noodles?|pasta)"],
  fish: ["vegan worcestershire"],
};

/** Other names people give the same foods, so "dairy" is checked as milk. */
export const ALIASES: Record<string, Major[]> = {
  dairy: ["milk"], "dairy products": ["milk"], "milk products": ["milk"], "milk protein": ["milk"], "cow's milk": ["milk"], "cows milk": ["milk"], "cow milk": ["milk"], lactose: ["milk"], casein: ["milk"],
  egg: ["eggs"], "egg white": ["eggs"], "egg whites": ["eggs"], "egg yolk": ["eggs"], "egg yolks": ["eggs"],
  "shell fish": ["shellfish"], crustacean: ["shellfish"], crustaceans: ["shellfish"], mollusc: ["shellfish"], molluscs: ["shellfish"], mollusk: ["shellfish"], mollusks: ["shellfish"], seafood: ["fish", "shellfish"],
  "tree nut": ["tree nuts"], treenuts: ["tree nuts"], nut: ["tree nuts", "peanuts"], nuts: ["tree nuts", "peanuts"],
  peanut: ["peanuts"], groundnut: ["peanuts"], groundnuts: ["peanuts"],
  gluten: ["wheat"], celiac: ["wheat"], coeliac: ["wheat"], "wheat flour": ["wheat"], flour: ["wheat"],
  soya: ["soy"], soybean: ["soy"], soybeans: ["soy"], "sesame seed": ["sesame"], "sesame seeds": ["sesame"], tahini: ["sesame"],
};
const OTHER_GLUTEN = ["barley", "rye", "malt", "brewer'?s yeast"];
export const ALSO: Record<string, string[]> = { gluten: OTHER_GLUTEN, celiac: OTHER_GLUTEN, coeliac: OTHER_GLUTEN };
