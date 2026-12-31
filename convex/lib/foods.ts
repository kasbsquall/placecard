/** The nine major allergens US labels must name (FALCPA and the FASTER Act). */
export const MAJOR = [
  "milk", "eggs", "fish", "shellfish", "tree nuts", "peanuts", "wheat", "soy", "sesame",
] as const;
export type Major = (typeof MAJOR)[number];

// Every word also matches its plural. Shellfish covers molluscs too, which US law leaves out.
export const WORDS: Record<Major, string[]> = {
  milk: ["milk", "milk ?fat", "buttermilk", "butter", "butter ?fat", "buttercream", "cream", "creme", "creamer", "half ?(?:and|&|n) ?half", "cheese", "parmesan", "parmigiano", "reggiano", "romano", "pecorino", "mozzarella", "cheddar", "feta", "ricotta", "mascarpone", "gouda", "brie", "gruyere", "provolone", "asiago", "paneer", "kefir", "quark", "skyr", "yogurt", "yoghurt", "ghee", "whey", "casein", "caseinate", "lactose", "lactalbumin", "lactoglobulin", "curd", "custard", "dairy", "dulce de leche", "gelato", "hollandaise", "bechamel", "pesto", "nutella", "havarti", "burrata", "halloumi", "queso", "colby", "monterey jack", "swiss(?! chard)", "camembert", "neufchatel", "lactoferrin", "milkshake", "manchego", "cotija", "gorgonzola", "m(?:u|ue)nster", "stilton", "fontina", "labneh", "limburger", "tzatziki", "alfredo", "raclette", "emmental(?:er)?", "edam", "jarlsberg", "roquefort", "pepper jack", "oaxaca", "crema", "white chocolate", "tiramisu", "cheesecake", "cannoli", "lassi", "raita", "kulfi", "panna cotta", "creme brulee", "quiche", "simplesse"],
  eggs: ["egg", "egg ?yolk", "egg ?white", "yolk", "eggnog", "albumen", "albumin", "ovalbumin", "lysozyme", "mayonnaise", "mayo", "meringue", "aioli", "hollandaise", "ovomucoid", "livetin", "egg ?beater", "bearnaise", "ovomucin", "ovotransferrin", "ovoglobulin", "conalbumin", "vitellin", "tartar sauce", "challah", "quiche", "zabaglione", "sabayon", "frittata", "omelett?e?", "souffle", "remoulade", "advocaat", "carbonara", "creme brulee", "simplesse"],
  fish: ["fish", "anchov(?:y|ie)", "salmon", "tuna", "cod", "haddock", "halibut", "tilapia", "trout", "sardine", "mackerel", "herring", "kipper", "bass", "pollock", "bonito", "catfish", "swordfish", "whitefish", "monkfish", "snapper", "sole", "flounder", "grouper", "perch", "mahi", "eel", "surimi", "caviar", "roe", "dashi", "isinglass", "worcestershire", "finfish", "swai", "pangasius", "basa", "hake", "smelt", "barramundi", "branzino", "orange roughy", "lox", "walleye", "yellowtail", "ahi", "unagi", "menhaden", "nam pla", "(?!(?:shell|cray|craw|cuttle|jelly|star)fish)\\p{L}+fish", "arctic char", "sturgeon", "lutefisk", "nuoc mam", "tobiko", "ikura", "masago", "katsuobushi", "pike", "turbot", "skate", "marlin", "wahoo", "amberjack", "hamachi", "maguro", "shad", "sprat", "whiting", "hoki", "cobia", "carp", "mullet", "pilchard", "gravlax", "taramasalata", "bottarga", "garum", "bouillabaisse", "cioppino"],
  shellfish: ["shell ?fish", "crustacean", "shrimp", "prawn", "crab", "crab ?meat", "lobster", "crayfish", "crawfish", "krill", "langoustine", "scampi", "surimi", "mollus[ck]", "clam", "mussel", "oyster", "scallop", "squid", "calamari", "octopus", "abalone", "cockle", "whelk", "langostino", "crawdad", "conch", "cuttlefish", "escargot", "geoduck", "xo sauce", "periwinkle", "sea urchin", "limpet", "snail", "sea cucumber", "barnacle", "quahog", "bouillabaisse", "cioppino", "glucosamine", "chitosan"],
  "tree nuts": ["nut", "(?:cashew|pine|pecan|brazil|pistachio|macadamia|almond|hickory) ?nut", "almond", "cashew", "walnut", "pecan", "pistachio", "hazelnut", "filbert", "macadamia", "chestnut", "pignoli", "praline", "marzipan", "frangipane", "gianduja", "nougat", "nutella", "amaretto", "pesto", "tree ?nut", "(?:almond|cashew|hazelnut|macadamia|pistachio|walnut|pecan) ?milk", "nut ?meat", "pignolia", "pinon", "gianduia", "orgeat", "baklava", "macaron", "frangelico", "beech ?nut", "amaretti", "dukkah", "romesco", "macaroon", "nocciola", "noisette", "amandine", "almondine", "torrone", "turron", "pralin"],
  peanuts: ["peanut", "ground ?nut", "arachis", "monkey nut", "beer nut", "satay", "goober", "reese'?s", "(?<!(?:tree|pine|soy|brazil|macadamia|cashew|pecan|pistachio|walnut|almond|hazel|cob|kaju|pignoli|hickory|tiger|shea|kola|pili|corn|cocoa|ginkgo|candle|betel) )nut", "nut ?meat", "pad thai", "massaman", "mandelona", "cacahuate", "cacahuete"],
  wheat: ["wheat", "whole ?wheat", "wheat ?germ", "wheat ?berr(?:y|ie)", "breaded", "breading", "shortbread", "whole ?meal", "flour", "semolina", "durum", "spelt", "farro", "farina", "einkorn", "emmer", "kamut", "triticale", "couscous", "bulgh?ur", "seitan", "gluten", "bread ?crumb", "panko", "crouton", "bread", "flatbread", "sourdough", "baguette", "brioche", "pita", "naan", "matzoh?", "pasta", "noodle", "orzo", "spaghetti", "macaroni", "penne", "linguini", "lasagn(?:a|e)", "tagliatelle", "rigatoni", "fusilli", "cracker", "croissant", "udon", "ramen", "pastry", "pastries", "filo", "phyllo", "graham", "wheat ?flour", "wheat ?gluten", "wheat ?grass", "freekeh", "khorasan", "matzah", "matza", "atta", "cracker meal", "fettuccine", "linguine", "bagel", "pretzel", "ditalini", "saltine", "wonton", "gnocchi", "pizza", "pie crust", "pie shell", "biscuit", "cookie", "waffle", "pancake", "muffin", "crepe", "do(?:ugh)?nut", "tortellini", "ravioli", "vermicelli", "farfalle", "bucatini", "cavatappi", "rotini", "ziti", "cannelloni", "manicotti", "dumpling", "gyoza", "potsticker", "tempura", "roux", "somen", "soba", "lavash", "ciabatta", "focaccia", "challah", "toast", "melba", "stuffing", "quiche", "triticum"],
  soy: ["soy", "soya", "soja", "soy ?bean", "soya ?bean", "soy ?milk", "tofu", "tempeh", "edamame", "miso", "natto", "okara", "yuba", "tamari", "shoyu", "teriyaki", "hoisin", "soy ?nut", "tvp", "textured vegetable protein", "bean curd", "doenjang", "gochujang", "ponzu", "inari", "kinako", "dofu", "liquid aminos", "ssamjang", "hydrolyzed vegetable protein", "black bean sauce"],
  sesame: ["sesame", "tahini", "tahina", "hummus", "houmous", "benne", "gingelly", "halvah?", "za'?atar", "gomasio", "furikake", "dukkah", "sesamum", "tehina", "techina", "gomashio", "everything bagel", "baba ganoush", "sesamol", "sesamolin", "ajonjoli", "tahin"],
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
  eggs: [free("egg"), "vegan may(?:o|onnaise)"],
  shellfish: [free("shellfish"), "oyster mushrooms?", "crab apples?"],
  peanuts: [free("(?:peanut|nut)")],
  soy: [free("soy"), "coconut (?:liquid )?aminos"],
  sesame: [free("sesame")],
  milk: [free("(?:dairy|milk)"), "non dairy", "(?:cocoa|cacao|shea|pumpkin seed|peanut|almond|cashew|hazelnut|pistachio|nut|apple|sunflower(?: seed)?|vegan) butter", "(?:coconut|almond|cashew|oat|soy) (?:yogurt|yoghurt|cheese|creamer|whipped cream|ice cream)", "vegan (?:cheese|cream)", "(?:coconut|almond|oat|rice|soy|cashew|hemp|macadamia|pea|vegan) milk(?! chocolate)", "coconut cream", "cream of coconut", "milk thistle", "cream of tartar", "butter ?(?:beans?|lettuce)"],
  "tree nuts": [free("(?:tree ?)?nut"), "walnut creek", "tiger nuts?", "water chestnuts?", "(?:monkey|beer|soy) nuts?"],
  wheat: [free("(?:gluten|wheat)"), "(?:rice|rye|barley|almond|corn|coconut|chickpea|tapioca|potato|oat|cassava|sorghum|millet|buckwheat|soy|mustard|quinoa|teff|lentil|pea|lupin|lupine) flour", "(?:rice|glass|corn|chickpea|lentil|sweet potato) (?:noodles?|pasta|crackers?)"],
  fish: ["vegan worcestershire", "goldfish"],
};

/**
 * Foods that usually have wheat, milk, egg or fish in them, and are also sold without. An unread "panko" is
 * flagged for wheat. Once its label is read, the label says whether there's wheat, and a rice panko isn't.
 */
export const USUALLY = /\b(?:panko|(?:bread ?)?crumbs?|bread|crackers?|croutons?|pasta|noodles?|spaghetti|tortillas?|pretzels?|(?:pie|tart) (?:shell|crust)s?|parmesan|cheese|mozzarella|cheddar|feta|butter|margarine|yogh?urt|cream|mayo(?:nnaise)?|caesar|worcestershire)\b/gi;

/** Other names people give the same foods, so "dairy" is checked as milk. */
export const ALIASES: Record<string, Major[]> = {
  dairy: ["milk"], "dairy products": ["milk"], "milk products": ["milk"], "milk protein": ["milk"], "cow's milk": ["milk"], "cows milk": ["milk"], "cow milk": ["milk"], lactose: ["milk"], casein: ["milk"],
  egg: ["eggs"], "egg white": ["eggs"], "egg whites": ["eggs"], "egg yolk": ["eggs"], "egg yolks": ["eggs"],
  "shell fish": ["shellfish"], crustacean: ["shellfish"], crustaceans: ["shellfish"], mollusc: ["shellfish"], molluscs: ["shellfish"], mollusk: ["shellfish"], mollusks: ["shellfish"], seafood: ["fish", "shellfish"],
  finfish: ["fish"], "crustacean shellfish": ["shellfish"], "tree nut": ["tree nuts"], treenuts: ["tree nuts"], nut: ["tree nuts", "peanuts"], nuts: ["tree nuts", "peanuts"],
  peanut: ["peanuts"], groundnut: ["peanuts"], groundnuts: ["peanuts"],
  gluten: ["wheat"], celiac: ["wheat"], coeliac: ["wheat"], "wheat flour": ["wheat"], flour: ["wheat"],
  soya: ["soy"], soybean: ["soy"], soybeans: ["soy"], "sesame seed": ["sesame"], "sesame seeds": ["sesame"], tahini: ["sesame"],
};
const OTHER_GLUTEN = ["barley", "rye", "malt", "malted", "brewer'?s (?:dried )?yeast"];
const CHEESES = ["parmesan", "parmigiano", "pecorino", "mozzarella", "cheddar", "feta", "ricotta", "mascarpone", "gouda", "brie", "gruyere", "provolone", "asiago", "paneer", "havarti", "burrata", "queso", "colby", "monterey jack", "swiss(?! chard)", "camembert", "neufchatel"];
const SULFITES = ["sul(?:f|ph)ite", "(?:meta)?bisul(?:f|ph)ite", "metabisul(?:f|ph)ite", "sul(?:f|ph)ur dioxide"];
/** Other names for foods outside the nine that guests often avoid. Looked up in the singular. */
export const ALSO: Record<string, string[]> = {
  gluten: OTHER_GLUTEN, celiac: OTHER_GLUTEN, coeliac: OTHER_GLUTEN, barley: ["malt", "malted"],
  sulfite: SULFITES, sulphite: SULFITES,
  corn: ["corn ?(?:starch|flour|meal|syrup)", "maize", "masa", "popcorn", "hominy", "polenta", "grits"],
  shrimp: ["prawn"], prawn: ["shrimp"], hazelnut: ["filbert"], almond: ["marzipan", "amaretto", "frangipane"], cheese: CHEESES,
  kiwi: ["kiwi ?fruit"], coconut: ["coconut ?(?:milk|oil|water)"], mustard: ["dijon"], celery: ["celeriac"], oat: ["oatmeal"],
  lupin: ["lupine", "lupini"], lupine: ["lupin", "lupini"], chickpea: ["garbanzo", "hummus"], garbanzo: ["chickpea", "hummus"],
  mushroom: ["shiitake", "cremini", "portobello", "porcini", "oyster mushroom"], pork: ["bacon", "ham", "lard", "prosciutto", "pancetta"],
  msg: ["monosodium glutamate"], buckwheat: ["kasha"],
  "red 40": ["red (?:no\\.? ?|# ?)40", "allura red"], "yellow 5": ["yellow (?:no\\.? ?|# ?)5", "tartrazine"],
};
