/**
 * Thali AI — Indian food catalogue (Phase 4).
 *
 * One row per dish with per-100 g values, a default household portion in an
 * Indian unit, a plausible kcal band for that portion, Hinglish aliases and a
 * source label. The importer refuses any row without a source, and the seed
 * mutation stores this label with every row so `/log` can cite it.
 *
 * Honesty note: these are hand-written, rounded estimates for home-style Indian
 * preparations. They were NOT extracted from, and have not been verified against,
 * IFCT 2017 (NIN), USDA FoodData Central or any other dataset. They are
 * plausible figures from general nutrition knowledge — not lab measurements of
 * any household's recipe. Oil, portion and recipe variance move real calories a
 * lot. The number is stored per 100 g so a different katori size still scales
 * correctly, and every row carries this caveat as its `source`.
 *
 * Nothing here talks to Convex, React or the network: it is plain data plus a
 * builder, so it can be imported by tests, the app and the seed mutation.
 */

import type { PortionUnit } from "./scan";

export type DishClass =
  | "vegan"
  | "vegetarian"
  | "eggetarian"
  | "non_vegetarian";

export interface FoodSeedRow {
  slug: string;
  name: string;
  local_name: string | null;
  aliases: string[];
  dish_class: DishClass;
  jain_friendly: boolean;
  category: string;
  per_100g: {
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  default_portion: { value: number; unit: PortionUnit; grams: number };
  kcal_range: { min: number; max: number };
  reference_code: string;
  source: string;
}

export const FOOD_SEED_SOURCE =
  "Thali AI hand-written estimate, rounded per 100 g; not extracted from or verified against IFCT/USDA datasets";

/**
 * Compact tuple: [slug, name, local, aliases, class, jain, kcal, protein,
 * carbs, fat, fibre, portion value, portion unit, portion grams, category,
 * source override].
 */
type Row = [
  string,
  string,
  string,
  string,
  DishClass,
  boolean,
  number,
  number,
  number,
  number,
  number,
  number,
  PortionUnit,
  number,
  string,
  string?,
];

const R: Row[] = [
  // --- dals, legumes & south Indian gravies -------------------------
  ["dal-tadka", "Dal Tadka", "Dal", "daal|dal fry|toor dal|arhar dal|yellow dal", "vegetarian", false, 110, 5, 15, 4, 4, 1, "katori", 150, "dal"],
  ["dal-makhani", "Dal Makhani", "Dal Makhani", "maa ki dal|black dal|butter dal", "vegetarian", false, 150, 6, 14, 8, 4, 1, "katori", 150, "dal"],
  ["dal-fry", "Dhaba Dal Fry", "Dal Fry", "dhaba dal|restaurant dal", "vegetarian", false, 140, 6, 14, 6, 4, 1, "katori", 150, "dal"],
  ["rajma", "Rajma", "Rajma", "rajma curry|kidney bean curry|chitra rajma", "vegan", true, 130, 7, 18, 3, 6, 1, "katori", 150, "dal"],
  ["chana-masala", "Chana Masala", "Chole", "chole|cholay|chickpea curry|kabuli chana", "vegan", true, 145, 7, 20, 5, 7, 1, "katori", 150, "dal"],
  ["lobia", "Lobia Curry", "Lobia", "black eyed peas|rongi|chawli", "vegan", true, 120, 7, 16, 3, 5, 1, "katori", 150, "dal"],
  ["moong-dal", "Moong Dal", "Moong Dal", "yellow dal|mung dal|moong dal tadka|dhuli moong", "vegetarian", true, 105, 6, 14, 3, 4, 1, "katori", 150, "dal"],
  ["green-moong", "Green Moong Dal", "Sabut Moong", "sabut moong|whole moong|green gram", "vegetarian", true, 110, 7, 15, 3, 5, 1, "katori", 150, "dal"],
  ["masoor-dal", "Masoor Dal", "Masoor Dal", "red lentil dal|pink dal|masur dal", "vegetarian", true, 112, 7, 16, 3, 4, 1, "katori", 150, "dal"],
  ["urad-dal", "Urad Dal", "Urad Dal", "black gram dal|dal urad|maa dal", "vegetarian", true, 130, 8, 16, 4, 5, 1, "katori", 150, "dal"],
  ["dal-palak", "Dal Palak", "Palak Dal", "spinach dal|palak dal", "vegetarian", true, 95, 6, 12, 3, 4, 1, "katori", 150, "dal"],
  ["dal-methi", "Dal Methi", "Methi Dal", "fenugreek dal", "vegetarian", true, 100, 6, 13, 3, 4, 1, "katori", 150, "dal"],
  ["sambar", "Sambar", "Sambar", "sambhar|sambhar dal|south indian dal", "vegetarian", true, 85, 4, 11, 2, 3, 1, "katori", 150, "dal"],
  ["rasam", "Rasam", "Rasam", "saaru|charu|tomato rasam", "vegan", true, 40, 2, 5, 1, 1, 1, "katori", 150, "dal"],
  ["kadhi", "Kadhi", "Kadhi", "kadhi pakora|yogurt curry|besan kadhi", "vegetarian", false, 95, 4, 9, 4, 1, 1, "katori", 150, "dal"],
  ["gujarati-kadhi", "Gujarati Kadhi", "Kadhi", "sweet kadhi|gujarati kadhi", "vegetarian", false, 100, 4, 10, 4, 1, 1, "katori", 150, "dal"],
  ["dal-dhokli", "Dal Dhokli", "Dal Dhokli", "dhokli|dal dhokli", "vegetarian", false, 130, 5, 19, 3, 4, 1, "katori", 200, "dal"],
  ["panchmel-dal", "Panchmel Dal", "Panchmel Dal", "panchratan dal|five lentil dal", "vegetarian", true, 115, 6, 15, 3, 4, 1, "katori", 150, "dal"],
  ["amti", "Amti", "Amti", "maharashtrian dal|dal amti", "vegan", true, 110, 5, 14, 4, 4, 1, "katori", 150, "dal"],
  ["kolhapuri-dal", "Kolhapuri Dal", "Kolhapuri Dal", "spicy dal|kolhapuri", "vegan", true, 120, 6, 15, 4, 5, 1, "katori", 150, "dal"],
  ["chana-dal", "Chana Dal", "Chana Dal", "bengal gram dal|split chana", "vegetarian", true, 125, 7, 18, 3, 6, 1, "katori", 150, "dal"],
  ["varan", "Varan", "Varan", "maharashtrian dal|varan bhaat", "vegetarian", true, 100, 6, 13, 3, 3, 1, "katori", 150, "dal"],
  ["pappu", "Pappu", "Pappu", "andhra dal|pappu charu", "vegan", true, 115, 6, 15, 4, 4, 1, "katori", 150, "dal"],
  ["parippu", "Parippu", "Parippu", "kerala dal|parippu curry", "vegan", true, 120, 6, 15, 5, 4, 1, "katori", 150, "dal"],
  ["moru-kootan", "Moru Kootan", "Moru Kootan", "kerala yogurt curry|morkuzhambu", "vegetarian", false, 85, 3, 9, 4, 2, 1, "katori", 150, "dal"],
  ["misal", "Misal", "Misal", "misal pav|usal|matki usal", "vegan", true, 140, 7, 16, 6, 5, 1, "katori", 200, "dal"],
  ["matki-usal", "Matki Usal", "Usal", "moth bean curry|usal", "vegan", true, 120, 8, 12, 4, 4, 1, "katori", 150, "dal"],
  ["chana-saag", "Chana Saag", "Chana Saag", "chickpea spinach|saag chana", "vegan", true, 130, 7, 13, 6, 5, 1, "katori", 150, "dal"],
  ["dal-panchratan", "Dal Panchratan", "Dal", "five dal|panchratna", "vegetarian", true, 118, 6, 15, 4, 4, 1, "katori", 150, "dal"],

  // --- sabzi, paneer & vegetable curries ----------------------------
  ["aloo-gobi", "Aloo Gobi", "Aloo Gobi", "gobhi aloo|potato cauliflower", "vegan", true, 120, 3, 12, 6, 4, 1, "katori", 150, "sabzi"],
  ["aloo-matar", "Aloo Matar", "Aloo Matar", "matar aloo|peas potato", "vegan", true, 125, 4, 15, 5, 4, 1, "katori", 150, "sabzi"],
  ["aloo-jeera", "Jeera Aloo", "Aloo Jeera", "cumin potato|dry aloo", "vegan", true, 130, 2, 18, 5, 2, 1, "katori", 150, "sabzi"],
  ["bhindi-masala", "Bhindi Masala", "Bhindi", "okra masala|bhindi do pyaza|lady finger", "vegan", true, 105, 2, 8, 7, 4, 1, "katori", 120, "sabzi"],
  ["bharwa-bhindi", "Bharwa Bhindi", "Bhindi", "stuffed okra|bharwa bhindi", "vegan", true, 120, 3, 10, 8, 4, 1, "katori", 120, "sabzi"],
  ["baingan-bharta", "Baingan Bharta", "Baingan Bharta", "eggplant bharta|bharta|aubergine", "vegan", true, 110, 2, 8, 8, 4, 1, "katori", 150, "sabzi"],
  ["begun-pora", "Begun Pora", "Begun Pora", "bengali baingan|roasted eggplant", "vegan", true, 100, 2, 7, 7, 4, 1, "katori", 150, "sabzi"],
  ["aloo-baingan", "Aloo Baingan", "Aloo Baingan", "potato eggplant|aloo begun", "vegan", true, 115, 2, 12, 6, 4, 1, "katori", 150, "sabzi"],
  ["lauki-sabzi", "Lauki Sabzi", "Lauki", "bottle gourd|dudhi|ghiya", "vegan", true, 55, 1, 5, 3, 2, 1, "katori", 150, "sabzi"],
  ["tinda-masala", "Tinda Masala", "Tinda", "apple gourd|tindora", "vegan", true, 60, 1.5, 6, 3, 2, 1, "katori", 150, "sabzi"],
  ["karela-sabzi", "Karela Sabzi", "Karela", "bitter gourd|karela fry", "vegan", true, 70, 2, 6, 4, 3, 1, "katori", 120, "sabzi"],
  ["stuffed-karela", "Stuffed Karela", "Bharwa Karela", "bharwa karela|stuffed bitter gourd", "vegan", true, 100, 2, 8, 7, 4, 1, "katori", 120, "sabzi"],
  ["cabbage-sabzi", "Cabbage Sabzi", "Patta Gobi", "cabbage poriyal|patta gobi|cabbage stir fry", "vegan", true, 75, 2, 7, 4, 3, 1, "katori", 120, "sabzi"],
  ["gobhi-matar", "Gobhi Matar", "Gobhi Matar", "cauliflower peas", "vegan", true, 95, 3, 9, 5, 4, 1, "katori", 150, "sabzi"],
  ["mix-veg", "Mix Veg", "Mix Veg", "mixed vegetables|veg curry|subz miloni", "vegan", true, 95, 3, 9, 5, 4, 1, "katori", 150, "sabzi"],
  ["paneer-butter-masala", "Paneer Butter Masala", "Paneer Makhani", "paneer makhani|butter paneer|paneer masala", "vegetarian", false, 220, 8, 10, 16, 2, 1, "katori", 150, "sabzi"],
  ["paneer-tikka", "Paneer Tikka", "Paneer Tikka", "grilled paneer|tandoori paneer", "vegetarian", false, 190, 14, 6, 12, 1, 1, "piece", 60, "sabzi"],
  ["palak-paneer", "Palak Paneer", "Palak Paneer", "spinach paneer|palak paneer", "vegetarian", false, 140, 8, 7, 9, 3, 1, "katori", 150, "sabzi"],
  ["shahi-paneer", "Shahi Paneer", "Shahi Paneer", "creamy paneer|royal paneer", "vegetarian", false, 210, 8, 12, 15, 2, 1, "katori", 150, "sabzi"],
  ["paneer-bhurji", "Paneer Bhurji", "Paneer Bhurji", "scrambled paneer|paneer bhujia", "vegetarian", false, 200, 13, 5, 14, 1, 1, "katori", 120, "sabzi"],
  ["matar-paneer", "Matar Paneer", "Matar Paneer", "peas paneer", "vegetarian", false, 150, 8, 10, 9, 3, 1, "katori", 150, "sabzi"],
  ["paneer-do-pyaza", "Paneer Do Pyaza", "Paneer Do Pyaza", "paneer do pyaza|onion paneer", "vegetarian", false, 195, 10, 9, 13, 2, 1, "katori", 150, "sabzi"],
  ["tofu-bhurji", "Tofu Bhurji", "Tofu Bhurji", "tofu scramble|soy paneer", "vegan", true, 120, 10, 5, 7, 2, 1, "katori", 120, "sabzi"],
  ["soya-chunk-curry", "Soya Chunk Curry", "Soya Curry", "soya chunks|meal maker curry|nutrela", "vegan", true, 140, 12, 9, 6, 4, 1, "katori", 150, "sabzi"],
  ["mushroom-masala", "Mushroom Masala", "Mushroom Masala", "mushroom curry|khumb masala", "vegan", true, 110, 4, 7, 7, 3, 1, "katori", 150, "sabzi"],
  ["sarson-saag", "Sarson Ka Saag", "Sarson Saag", "mustard greens|saag", "vegetarian", false, 110, 4, 6, 8, 4, 1, "katori", 150, "sabzi"],
  ["methi-malai", "Methi Malai", "Methi Malai", "fenugreek cream curry|methi malai matar", "vegetarian", false, 160, 5, 8, 12, 3, 1, "katori", 150, "sabzi"],
  ["malai-kofta", "Malai Kofta", "Malai Kofta", "kofta curry|veg kofta", "vegetarian", false, 230, 5, 10, 19, 2, 1, "katori", 150, "sabzi"],
  ["dum-aloo", "Dum Aloo", "Dum Aloo", "kashmiri aloo|aloo dum", "vegetarian", false, 160, 3, 20, 7, 3, 1, "katori", 150, "sabzi"],
  ["undhiyu", "Undhiyu", "Undhiyu", "surti undhiyu|gujarati mixed veg", "vegetarian", false, 150, 4, 14, 9, 5, 1, "katori", 150, "sabzi"],
  ["pakora-curry", "Pakora Curry", "Kadhi Pakora", "pakora kadhi|besan pakora curry", "vegetarian", false, 170, 5, 14, 11, 3, 1, "katori", 150, "sabzi"],
  ["pithla", "Pithla", "Pithla", "besan pithla|maharashtrian pithla", "vegetarian", true, 120, 5, 14, 4, 3, 1, "katori", 150, "sabzi"],
  ["zunka", "Zunka", "Zunka", "besan zunka|jhunka", "vegetarian", true, 140, 6, 16, 5, 4, 1, "katori", 150, "sabzi"],
  ["thalipeeth", "Thalipeeth", "Thalipeeth", "multigrain roti|thalipeeth", "vegetarian", true, 220, 7, 30, 7, 4, 1, "piece", 70, "sabzi"],
  ["raw-banana-curry", "Raw Banana Curry", "Kaccha Kela", "kacche kele ki sabzi|plantain curry", "vegan", true, 110, 2, 15, 4, 3, 1, "katori", 150, "sabzi"],
  ["yam-curry", "Yam Curry", "Suran", "jimikand|elephant foot yam|suran curry", "vegan", true, 125, 2, 18, 5, 3, 1, "katori", 150, "sabzi"],
  ["kathal-sabzi", "Kathal Sabzi", "Kathal", "jackfruit curry|kathal ki sabzi", "vegan", true, 140, 2, 14, 8, 5, 1, "katori", 150, "sabzi"],
  ["drumstick-curry", "Drumstick Curry", "Sahjan", "moringa curry|drumstick sabzi", "vegan", true, 85, 2, 8, 4, 3, 1, "katori", 150, "sabzi"],
  ["palak-corn", "Palak Corn", "Palak Makai", "spinach corn|makai palak", "vegetarian", false, 130, 4, 12, 7, 3, 1, "katori", 150, "sabzi"],
  ["avial", "Avial", "Avial", "kerala avial|mixed veg coconut", "vegetarian", false, 110, 3, 9, 7, 4, 1, "katori", 150, "sabzi"],
  ["thoran", "Cabbage Thoran", "Thoran", "kerala thoran|cabbage coconut stir fry", "vegan", true, 90, 2, 8, 5, 4, 1, "katori", 120, "sabzi"],
  ["olan", "Olan", "Olan", "kerala olan|ash gourd coconut milk", "vegan", true, 75, 2, 6, 5, 2, 1, "katori", 150, "sabzi"],
  ["erissery", "Erissery", "Erissery", "kerala pumpkin curry|erissery", "vegetarian", false, 120, 4, 12, 6, 4, 1, "katori", 150, "sabzi"],
  ["ennai-kathirikai", "Ennai Kathirikai", "Kathirikai", "stuffed brinjal|chettinad brinjal", "vegan", true, 120, 2, 9, 8, 4, 1, "katori", 120, "sabzi"],
  ["beans-poriyal", "Beans Poriyal", "Poriyal", "green beans poriyal|beans usili", "vegan", true, 85, 2, 8, 5, 4, 1, "katori", 120, "sabzi"],
  ["beetroot-poriyal", "Beetroot Poriyal", "Poriyal", "beetroot thoran|beet stir fry", "vegan", true, 90, 2, 10, 4, 3, 1, "katori", 120, "sabzi"],
  ["soya-keema", "Soya Keema", "Soya Keema", "soya granules|meal maker keema", "vegan", true, 130, 11, 8, 6, 4, 1, "katori", 150, "sabzi"],
  ["veg-keema", "Veg Keema", "Veg Keema", "vegetarian keema|matar keema", "vegan", true, 120, 4, 12, 6, 4, 1, "katori", 150, "sabzi"],
  ["kootu", "Kootu", "Kootu", "vegetable kootu|kerala kootu", "vegetarian", false, 110, 4, 12, 5, 4, 1, "katori", 150, "sabzi"],
  ["aloo-gobhi-dry", "Aloo Gobhi Dry", "Sookhi Gobhi", "dry aloo gobhi|sukhi sabzi", "vegan", true, 110, 3, 12, 6, 4, 1, "katori", 150, "sabzi"],
  ["pav-bhaji", "Pav Bhaji", "Pav Bhaji", "bhaji|mumbai pav bhaji", "vegetarian", false, 150, 3, 15, 8, 4, 1, "plate", 300, "street"],
  ["chole-bhature", "Chole Bhature", "Chole Bhature", "chole bhature|chana bhatura", "vegetarian", false, 200, 6, 24, 9, 3, 1, "plate", 400, "street"],
  ["puri-sagu", "Puri Sagu", "Puri Sagu", "puri with potato curry|masala puri", "vegetarian", false, 220, 4, 26, 11, 3, 1, "plate", 250, "street"],

  // --- breads ------------------------------------------------------
  ["roti", "Roti", "Roti", "chapati|phulka|chapatti|rotli", "vegetarian", true, 300, 9, 52, 6, 8, 1, "roti", 35, "bread"],
  ["tandoori-roti", "Tandoori Roti", "Tandoori Roti", "tandoor roti|naan roti", "vegetarian", true, 320, 9, 55, 7, 8, 1, "roti", 60, "bread"],
  ["naan", "Naan", "Naan", "plain naan|nan", "vegetarian", true, 330, 9, 50, 10, 2, 1, "piece", 90, "bread"],
  ["butter-naan", "Butter Naan", "Butter Naan", "naan with butter|makhan naan", "vegetarian", true, 380, 9, 50, 16, 2, 1, "piece", 95, "bread"],
  ["garlic-naan", "Garlic Naan", "Garlic Naan", "lehsun naan|garlic nan", "vegetarian", true, 350, 9, 51, 12, 2, 1, "piece", 95, "bread"],
  ["paratha", "Paratha", "Paratha", "plain paratha|parantha", "vegetarian", true, 330, 6, 45, 13, 4, 1, "piece", 70, "bread"],
  ["aloo-paratha", "Aloo Paratha", "Aloo Paratha", "potato paratha|aloo ka paratha", "vegetarian", true, 280, 5, 38, 12, 4, 1, "piece", 110, "bread"],
  ["paneer-paratha", "Paneer Paratha", "Paneer Paratha", "paneer ka paratha|cheese paratha", "vegetarian", false, 300, 8, 33, 14, 3, 1, "piece", 120, "bread"],
  ["puri", "Puri", "Puri", "poori|fried roti", "vegetarian", true, 450, 7, 45, 26, 3, 2, "piece", 60, "bread"],
  ["bhatura", "Bhatura", "Bhatura", "bhature|fried naan", "vegetarian", true, 380, 8, 46, 18, 2, 1, "piece", 80, "bread"],
  ["missi-roti", "Missi Roti", "Missi Roti", "missi roti|besan roti", "vegetarian", true, 310, 11, 48, 8, 7, 1, "roti", 50, "bread"],
  ["bajra-roti", "Bajra Roti", "Bajra Roti", "bajre ki roti|pearl millet roti", "vegetarian", true, 340, 9, 55, 8, 8, 1, "roti", 50, "bread"],
  ["jowar-roti", "Jowar Roti", "Jowar Roti", "jolada roti|sorghum roti", "vegetarian", true, 320, 8, 58, 6, 7, 1, "roti", 50, "bread"],
  ["rumali-roti", "Rumali Roti", "Rumali", "roomali roti|handkerchief roti", "vegetarian", true, 300, 9, 55, 5, 2, 1, "piece", 55, "bread"],
  ["kulcha", "Kulcha", "Kulcha", "amritsari kulcha|stuffed kulcha", "vegetarian", true, 330, 9, 52, 10, 2, 1, "piece", 90, "bread"],
  ["lachha-paratha", "Lachha Paratha", "Lachha Paratha", "layered paratha|laccha parantha", "vegetarian", true, 360, 7, 46, 16, 4, 1, "piece", 90, "bread"],
  ["sheermal", "Sheermal", "Sheermal", "saffron roti|shermal", "vegetarian", false, 320, 8, 52, 9, 1, 1, "piece", 80, "bread"],
  ["bread-slice", "Bread Slice", "Bread", "white bread|toast|pav", "vegan", true, 265, 9, 49, 3, 3, 2, "piece", 60, "bread"],

  // --- rice --------------------------------------------------------
  ["plain-rice", "Plain Rice", "Chawal", "steamed rice|white rice|bhaat", "vegan", true, 130, 2.7, 28, 0.3, 0.4, 1, "katori", 150, "rice"],
  ["jeera-rice", "Jeera Rice", "Jeera Rice", "cumin rice|jeera chawal", "vegetarian", true, 160, 3, 30, 4, 1, 1, "katori", 150, "rice"],
  ["veg-pulao", "Veg Pulao", "Pulao", "vegetable pulao|pulav", "vegetarian", true, 150, 3, 24, 4, 3, 1, "katori", 200, "rice"],
  ["peas-pulao", "Peas Pulao", "Matar Pulao", "matar pulao|pea pilaf", "vegetarian", true, 145, 4, 24, 3, 3, 1, "katori", 200, "rice"],
  ["chicken-biryani", "Chicken Biryani", "Chicken Biryani", "biryani|murg biryani", "non_vegetarian", false, 190, 9, 23, 7, 2, 1, "plate", 350, "rice"],
  ["mutton-biryani", "Mutton Biryani", "Mutton Biryani", "lamb biryani|gosht biryani", "non_vegetarian", false, 230, 11, 22, 11, 2, 1, "plate", 350, "rice"],
  ["veg-biryani", "Veg Biryani", "Veg Biryani", "vegetable biryani|veg dum biryani", "vegetarian", true, 165, 4, 26, 5, 3, 1, "plate", 350, "rice"],
  ["egg-biryani", "Egg Biryani", "Anda Biryani", "anda biryani|egg dum biryani", "eggetarian", false, 180, 7, 24, 6, 2, 1, "plate", 350, "rice"],
  ["prawn-biryani", "Prawn Biryani", "Prawn Biryani", "shrimp biryani|jhinga biryani", "non_vegetarian", false, 180, 10, 23, 5, 2, 1, "plate", 350, "rice"],
  ["lemon-rice", "Lemon Rice", "Nimbu Chawal", "chitranna|lemon chawal", "vegan", true, 145, 2, 26, 4, 1, 1, "katori", 150, "rice"],
  ["curd-rice", "Curd Rice", "Dahi Chawal", "thayir sadam|yogurt rice", "vegetarian", false, 120, 3, 18, 3, 1, 1, "katori", 200, "rice"],
  ["tamarind-rice", "Tamarind Rice", "Puliyodarai", "puliyogare|imli chawal", "vegan", true, 160, 2, 28, 5, 2, 1, "katori", 150, "rice"],
  ["khichdi", "Khichdi", "Khichdi", "khichri|moong khichdi|masala khichdi", "vegetarian", false, 110, 5, 17, 2, 3, 1, "katori", 200, "rice"],
  ["pongal", "Ven Pongal", "Pongal", "khara pongal|ghee pongal", "vegetarian", false, 130, 4, 20, 4, 3, 1, "katori", 200, "rice"],
  ["fried-rice", "Veg Fried Rice", "Fried Rice", "chinese fried rice|veg rice", "vegetarian", true, 175, 4, 28, 6, 2, 1, "plate", 300, "rice"],
  ["pulao-kashmiri", "Kashmiri Pulao", "Kashmiri Pulao", "fruit pulao|navratan pulao", "vegetarian", false, 185, 3, 28, 6, 3, 1, "katori", 200, "rice"],
  ["rice-rotli-thali", "Thali Rice Portion", "Bhaat", "rice portion|steamed chawal", "vegan", true, 130, 2.7, 28, 0.3, 0.4, 1, "bowl", 200, "rice"],

  // --- breakfast ---------------------------------------------------
  ["idli", "Idli", "Idli", "idly|steamed rice cake", "vegan", true, 150, 5, 30, 0.5, 2, 2, "piece", 100, "breakfast"],
  ["dosa", "Plain Dosa", "Dosa", "dose|sada dosa|rice crepe", "vegan", true, 150, 3, 26, 4, 2, 1, "piece", 90, "breakfast"],
  ["masala-dosa", "Masala Dosa", "Masala Dosa", "aloo masala dosa|mysore masala dosa", "vegan", true, 175, 4, 26, 6, 3, 1, "piece", 150, "breakfast"],
  ["rava-dosa", "Rava Dosa", "Rava Dosa", "semolina dosa|rava dosa", "vegetarian", true, 200, 5, 28, 7, 2, 1, "piece", 100, "breakfast"],
  ["uttapam", "Uttapam", "Uttapam", "utthapam|onion uttapam|oottapam", "vegan", true, 140, 4, 25, 3, 3, 1, "piece", 120, "breakfast"],
  ["medu-vada", "Medu Vada", "Vada", "vadai|urad vada|sambar vada", "vegan", true, 250, 6, 28, 13, 3, 2, "piece", 90, "breakfast"],
  ["poha", "Poha", "Poha", "pauwa|flattened rice|kanda poha", "vegan", true, 130, 2, 25, 3, 1, 1, "katori", 150, "breakfast"],
  ["upma", "Upma", "Upma", "uppuma|rava upma|semolina upma", "vegetarian", false, 110, 3, 17, 3, 2, 1, "katori", 150, "breakfast"],
  ["sabudana-khichdi", "Sabudana Khichdi", "Sabudana", "sago khichdi|sabudana", "vegetarian", false, 150, 2, 28, 4, 1, 1, "katori", 150, "breakfast"],
  ["misal-pav", "Misal Pav", "Misal Pav", "misal|misal pav", "vegan", true, 140, 6, 16, 6, 4, 1, "plate", 300, "breakfast"],
  ["dhokla", "Dhokla", "Dhokla", "khaman dhokla|steamed besan cake", "vegan", true, 160, 6, 22, 5, 2, 2, "piece", 120, "breakfast"],
  ["khaman", "Khaman", "Khaman", "khaman dhokla|nylon khaman", "vegan", true, 170, 6, 23, 6, 2, 2, "piece", 140, "breakfast"],
  ["thepla", "Thepla", "Thepla", "methi thepla|gujarati thepla", "vegetarian", true, 240, 6, 30, 10, 3, 2, "piece", 90, "breakfast"],
  ["vada-pav", "Vada Pav", "Vada Pav", "vadapav|mumbai vada pav", "vegan", true, 280, 7, 35, 12, 3, 1, "piece", 150, "breakfast"],
  ["egg-bhurji", "Egg Bhurji", "Anda Bhurji", "egg bhujia|scrambled eggs", "eggetarian", false, 180, 12, 3, 13, 0, 1, "katori", 120, "breakfast"],
  ["masala-omelette", "Masala Omelette", "Omelette", "omelet|anda omelette", "eggetarian", false, 170, 12, 3, 12, 0, 2, "piece", 120, "breakfast"],
  ["boiled-egg", "Boiled Egg", "Anda", "egg|hard boiled egg", "eggetarian", false, 155, 13, 1, 11, 0, 1, "piece", 50, "breakfast"],
  ["bread-omelette", "Bread Omelette", "Bread Omelette", "toast omelette|bread anda", "eggetarian", false, 200, 9, 18, 10, 1, 1, "serving", 150, "breakfast"],
  ["semiya-upma", "Semiya Upma", "Semiya", "vermicelli upma|seviyan upma", "vegetarian", false, 140, 3, 22, 4, 2, 1, "katori", 150, "breakfast"],
  ["puttu", "Puttu", "Puttu", "kerala puttu|steamed rice puttu", "vegan", true, 180, 3, 35, 3, 5, 1, "serving", 150, "breakfast"],
  ["appam", "Appam", "Appam", "palappam|lace appam", "vegan", true, 120, 2, 24, 1, 1, 1, "piece", 100, "breakfast"],
  ["veg-stew", "Veg Stew", "Ishtu", "kerala stew|coconut milk stew", "vegan", true, 90, 2, 8, 5, 2, 1, "katori", 150, "breakfast"],
  ["puri-bhaji", "Puri Bhaji", "Puri Bhaji", "poori bhaji|puri aloo", "vegetarian", false, 230, 4, 27, 12, 3, 1, "plate", 250, "breakfast"],
  ["aloo-poori", "Aloo Puri", "Aloo Puri", "aloo poori|potato puri", "vegetarian", false, 260, 5, 32, 12, 3, 1, "plate", 300, "breakfast"],
  ["chole-kulcha", "Chole Kulcha", "Chole Kulcha", "chana kulcha|chole with kulcha", "vegetarian", false, 190, 6, 24, 8, 4, 1, "plate", 350, "breakfast"],
  ["dalia", "Dalia", "Dalia", "broken wheat porridge|daliya", "vegetarian", false, 110, 4, 20, 2, 3, 1, "katori", 200, "breakfast"],
  ["oats-porridge", "Oats Porridge", "Oats", "oatmeal|dudh oats", "vegetarian", false, 110, 4, 18, 2, 3, 1, "katori", 200, "breakfast"],
  ["besan-chilla", "Besan Chilla", "Chilla", "besan cheela|gram flour pancake", "vegan", true, 180, 8, 20, 7, 4, 2, "piece", 120, "breakfast"],
  ["moong-chilla", "Moong Chilla", "Chilla", "green gram pancake|moong dal cheela", "vegan", true, 150, 8, 18, 4, 5, 2, "piece", 120, "breakfast"],
  ["pancake-indian", "Ragi Pancake", "Ragi Dosa", "ragi dosa|millet pancake", "vegetarian", true, 160, 5, 26, 4, 4, 2, "piece", 100, "breakfast"],

  // --- non-vegetarian ----------------------------------------------
  ["butter-chicken", "Butter Chicken", "Murgh Makhani", "murgh makhani|chicken makhani", "non_vegetarian", false, 220, 14, 6, 15, 1, 1, "katori", 150, "nonveg"],
  ["chicken-curry", "Chicken Curry", "Chicken Curry", "murg curry|home chicken curry", "non_vegetarian", false, 165, 15, 4, 10, 1, 1, "katori", 150, "nonveg"],
  ["chicken-tikka", "Chicken Tikka", "Chicken Tikka", "tandoori tikka|murgh tikka", "non_vegetarian", false, 190, 20, 3, 11, 0, 4, "piece", 120, "nonveg"],
  ["tandoori-chicken", "Tandoori Chicken", "Tandoori Chicken", "tandoori murg|grilled chicken", "non_vegetarian", false, 180, 22, 2, 9, 0, 1, "piece", 250, "nonveg"],
  ["chicken-korma", "Chicken Korma", "Chicken Korma", "murg korma|creamy chicken", "non_vegetarian", false, 210, 13, 6, 15, 1, 1, "katori", 150, "nonveg"],
  ["chicken-chettinad", "Chicken Chettinad", "Chettinad Chicken", "chettinad|spicy chicken", "non_vegetarian", false, 190, 17, 5, 12, 1, 1, "katori", 150, "nonveg"],
  ["chicken-tikka-masala", "Chicken Tikka Masala", "Chicken Tikka Masala", "tikka masala|chicken masala", "non_vegetarian", false, 200, 14, 7, 13, 1, 1, "katori", 150, "nonveg"],
  ["chicken-do-pyaza", "Chicken Do Pyaza", "Chicken Do Pyaza", "murg do pyaza|onion chicken", "non_vegetarian", false, 185, 16, 6, 11, 1, 1, "katori", 150, "nonveg"],
  ["chicken-kali-mirch", "Chicken Kali Mirch", "Kali Mirch Chicken", "pepper chicken|black pepper chicken", "non_vegetarian", false, 180, 17, 4, 11, 1, 1, "katori", 150, "nonveg"],
  ["chicken-65", "Chicken 65", "Chicken 65", "chicken sixty five|fried chicken", "non_vegetarian", false, 250, 18, 10, 15, 1, 4, "piece", 120, "nonveg"],
  ["chicken-kebab", "Chicken Kebab", "Kebab", "seekh kebab|murgh kebab", "non_vegetarian", false, 210, 20, 4, 13, 1, 2, "piece", 100, "nonveg"],
  ["chicken-lollipop", "Chicken Lollipop", "Lollipop", "chicken lollypop|wing lollipop", "non_vegetarian", false, 240, 18, 8, 15, 1, 2, "piece", 120, "nonveg"],
  ["mutton-curry", "Mutton Curry", "Mutton Curry", "gosht curry|lamb curry", "non_vegetarian", false, 240, 17, 4, 18, 1, 1, "katori", 150, "nonveg"],
  ["mutton-rogan-josh", "Mutton Rogan Josh", "Rogan Josh", "rogan josh|lamb rogan josh", "non_vegetarian", false, 250, 17, 5, 18, 1, 1, "katori", 150, "nonveg"],
  ["mutton-sukka", "Mutton Sukka", "Mutton Sukka", "dry mutton|sukka gosht", "non_vegetarian", false, 270, 20, 5, 20, 1, 1, "katori", 120, "nonveg"],
  ["mutton-kofta", "Mutton Kofta", "Kofta", "gosht kofta|mutton meatballs", "non_vegetarian", false, 230, 15, 7, 16, 2, 1, "katori", 150, "nonveg"],
  ["keema-matar", "Keema Matar", "Keema Matar", "kheema|minced meat peas", "non_vegetarian", false, 200, 14, 7, 13, 2, 1, "katori", 150, "nonveg"],
  ["lamb-keema", "Lamb Keema", "Keema", "mutton keema|minced lamb", "non_vegetarian", false, 220, 16, 4, 16, 1, 1, "katori", 150, "nonveg"],
  ["shammi-kebab", "Shammi Kebab", "Shammi Kebab", "shami kebab|minced kebab", "non_vegetarian", false, 230, 16, 7, 15, 2, 2, "piece", 90, "nonveg"],
  ["seekh-kebab", "Seekh Kebab", "Seekh Kebab", "mutton seekh|sikh kebab", "non_vegetarian", false, 250, 18, 4, 18, 1, 1, "piece", 80, "nonveg"],
  ["fish-curry", "Fish Curry", "Machli Curry", "machli curry|fish gravy", "non_vegetarian", false, 150, 15, 4, 8, 1, 1, "katori", 150, "nonveg"],
  ["fish-fry", "Fish Fry", "Machli Fry", "fried fish|tawa fish", "non_vegetarian", false, 190, 19, 5, 10, 1, 1, "piece", 120, "nonveg"],
  ["fish-moilee", "Fish Moilee", "Moilee", "kerala fish moilee|coconut fish curry", "non_vegetarian", false, 180, 12, 6, 11, 1, 1, "katori", 150, "nonveg"],
  ["fish-kerala-stew", "Kerala Fish Stew", "Fish Ishtu", "fish stew|ishtu", "non_vegetarian", false, 140, 12, 5, 8, 1, 1, "katori", 150, "nonveg"],
  ["tandoori-fish", "Tandoori Fish", "Tandoori Fish", "grilled fish|fish tikka", "non_vegetarian", false, 170, 20, 2, 9, 0, 1, "piece", 150, "nonveg"],
  ["prawn-masala", "Prawn Masala", "Jhinga Masala", "shrimp curry|prawn curry", "non_vegetarian", false, 160, 16, 5, 8, 1, 1, "katori", 150, "nonveg"],
  ["prawn-koliwada", "Prawn Koliwada", "Koliwada", "fried prawns|prawn fry", "non_vegetarian", false, 240, 16, 12, 14, 1, 4, "piece", 100, "nonveg"],
  ["egg-curry", "Egg Curry", "Anda Curry", "anda masala|egg masala", "eggetarian", false, 150, 9, 5, 10, 1, 2, "piece", 150, "nonveg"],
  ["egg-roast", "Egg Roast", "Anda Roast", "kerala egg roast|egg masala fry", "eggetarian", false, 170, 11, 6, 11, 1, 2, "piece", 150, "nonveg"],
  ["chicken-pakora", "Chicken Pakora", "Chicken Pakora", "fried chicken pakoda|murgh pakora", "non_vegetarian", false, 280, 18, 15, 17, 1, 4, "piece", 100, "nonveg"],
  ["egg-roll", "Egg Roll", "Egg Roll", "kathi roll|anda roll", "eggetarian", false, 250, 10, 25, 12, 2, 1, "piece", 180, "street"],
  ["chicken-roll", "Chicken Roll", "Chicken Roll", "kathi chicken roll|chicken wrap", "non_vegetarian", false, 260, 12, 25, 13, 2, 1, "piece", 200, "street"],
  ["chicken-frankie", "Chicken Frankie", "Frankie", "frankie roll|mumbai frankie", "non_vegetarian", false, 270, 10, 30, 12, 2, 1, "piece", 200, "street"],
  ["chicken-soup", "Chicken Soup", "Chicken Soup", "clear chicken soup|murg shorba", "non_vegetarian", false, 60, 7, 3, 2, 0, 1, "bowl", 250, "nonveg"],

  // --- snacks & chaat ---------------------------------------------
  ["samosa", "Samosa", "Samosa", "samosas|aloo samosa", "vegan", true, 260, 5, 30, 13, 3, 1, "piece", 50, "snack"],
  ["kachori", "Kachori", "Kachori", "kacchori|pyaz kachori", "vegetarian", true, 330, 5, 38, 18, 3, 1, "piece", 50, "snack"],
  ["pakora", "Pakora", "Pakoda", "bhajiya|fritters|onion pakora", "vegan", true, 315, 7, 28, 20, 4, 4, "piece", 80, "snack"],
  ["mirchi-bajji", "Mirchi Bajji", "Mirchi", "mirchi pakora|chilli bajji", "vegan", true, 320, 6, 28, 21, 4, 2, "piece", 90, "snack"],
  ["bonda", "Aloo Bonda", "Bonda", "batata vada|aloo bonda", "vegan", true, 290, 5, 33, 15, 3, 2, "piece", 100, "snack"],
  ["punugulu", "Punugulu", "Punugulu", "punukulu|dosa batter fritters", "vegan", true, 280, 6, 34, 13, 2, 4, "piece", 100, "snack"],
  ["bhel-puri", "Bhel Puri", "Bhel", "bhel|jhal muri", "vegan", true, 160, 4, 25, 5, 3, 1, "plate", 150, "street"],
  ["sev-puri", "Sev Puri", "Sev Puri", "sev poori|chaat", "vegan", true, 220, 5, 30, 9, 3, 1, "plate", 150, "street"],
  ["pani-puri", "Pani Puri", "Pani Puri", "golgappa|puchka|pani poori", "vegan", true, 170, 3, 28, 5, 3, 6, "piece", 120, "street"],
  ["dahi-puri", "Dahi Puri", "Dahi Puri", "dahi batata puri|curd puri", "vegetarian", false, 180, 5, 26, 6, 3, 1, "plate", 150, "street"],
  ["aloo-tikki", "Aloo Tikki", "Tikki", "aloo tikki chaat|potato patty", "vegetarian", true, 240, 4, 30, 12, 3, 2, "piece", 120, "street"],
  ["masala-peanuts", "Masala Peanuts", "Masala Mungfali", "peanut chaat|spiced peanuts", "vegan", true, 350, 14, 20, 25, 6, 1, "katori", 50, "snack"],
  ["roasted-chana", "Roasted Chana", "Bhuna Chana", "roasted gram|chana snack", "vegan", true, 365, 19, 58, 6, 17, 1, "katori", 50, "snack"],
  ["bhujia", "Bhujia", "Bhujia", "bikaneri bhujia|sev", "vegan", true, 480, 12, 40, 30, 5, 1, "katori", 30, "snack"],
  ["chakli", "Chakli", "Chakli", "murukku|chakri", "vegan", true, 450, 8, 52, 24, 3, 2, "piece", 60, "snack"],
  ["murmura", "Murmura", "Murmura", "puffed rice|kurmura|mamra", "vegan", true, 400, 8, 70, 10, 3, 1, "katori", 30, "snack"],
  ["mathri", "Mathri", "Mathri", "mathi|mathri", "vegetarian", true, 430, 8, 50, 22, 3, 2, "piece", 60, "snack"],
  ["namkeen-mix", "Namkeen Mix", "Mixture", "farsan|namkeen mixture", "vegan", true, 470, 12, 45, 27, 5, 1, "katori", 30, "snack"],
  ["khandvi", "Khandvi", "Khandvi", "khandvi|patuli", "vegetarian", false, 180, 7, 20, 7, 2, 2, "piece", 100, "snack"],
  ["dabeli", "Dabeli", "Dabeli", "kutchi dabeli|dabeli", "vegetarian", true, 260, 6, 36, 10, 3, 1, "piece", 150, "street"],
  ["veg-cutlet", "Veg Cutlet", "Cutlet", "vegetable cutlet|tikki", "vegan", true, 230, 5, 28, 11, 3, 2, "piece", 100, "snack"],
  ["cheese-balls", "Cheese Balls", "Cheese Balls", "cheese ball|cheese croquettes", "vegetarian", false, 320, 10, 25, 20, 1, 3, "piece", 100, "snack"],
  ["french-fries", "French Fries", "Fries", "fries|potato fries", "vegan", true, 312, 3.4, 41, 15, 4, 1, "serving", 100, "snack"],
  ["aloo-chop", "Aloo Chop", "Aloo Chop", "aloo chop|potato chop", "vegan", true, 280, 4, 32, 15, 3, 2, "piece", 100, "snack"],
  ["sabudana-vada", "Sabudana Vada", "Sabudana Vada", "sago vada|sabudana vade", "vegetarian", true, 300, 3, 35, 16, 1, 2, "piece", 100, "snack"],
  ["masala-vada", "Masala Vada", "Masala Vada", "chana dal vada|paruppu vadai", "vegan", true, 290, 8, 30, 15, 4, 2, "piece", 90, "snack"],
  ["mysore-bonda", "Mysore Bonda", "Bonda", "mysore bajji|bonda", "vegan", true, 270, 5, 32, 13, 2, 2, "piece", 90, "snack"],
  ["onion-bhaji", "Onion Bhaji", "Bhaji", "onion fritters|pyaz pakora", "vegan", true, 310, 7, 28, 19, 4, 3, "piece", 90, "snack"],
  ["paneer-pakora", "Paneer Pakora", "Paneer Pakoda", "fried paneer|paneer fritters", "vegetarian", false, 330, 13, 22, 22, 1, 3, "piece", 100, "snack"],
  ["corn-chaat", "Corn Chaat", "Bhutta", "masala corn|corn bhel", "vegetarian", true, 120, 3, 18, 4, 3, 1, "katori", 150, "street"],
  ["peanut-chaat", "Peanut Chaat", "Chana Chaat", "mungfali chaat|peanut salad", "vegan", true, 180, 7, 12, 12, 4, 1, "katori", 100, "street"],
  ["fruit-chaat", "Fruit Chaat", "Fruit Chaat", "fruit salad chaat|masala fruit", "vegan", true, 80, 1, 18, 0.3, 2, 1, "katori", 150, "street"],
  ["ragda-pattice", "Ragda Pattice", "Ragda Pattice", "ragda pattice|pattice", "vegan", true, 190, 6, 24, 8, 4, 1, "plate", 300, "street"],

  // --- sweets -----------------------------------------------------
  ["gulab-jamun", "Gulab Jamun", "Gulab Jamun", "gulab jamoon|jamun", "vegetarian", false, 330, 4, 50, 13, 1, 1, "piece", 50, "sweet"],
  ["rasgulla", "Rasgulla", "Rasgulla", "rasgulla|rosogolla", "vegetarian", false, 190, 4, 38, 3, 0, 1, "piece", 50, "sweet"],
  ["jalebi", "Jalebi", "Jalebi", "jilebi|jalebi", "vegetarian", false, 380, 3, 60, 15, 0, 1, "serving", 50, "sweet"],
  ["ladoo", "Motichoor Ladoo", "Ladoo", "laddu|motichoor laddu", "vegetarian", false, 400, 6, 55, 17, 2, 1, "piece", 40, "sweet"],
  ["besan-ladoo", "Besan Ladoo", "Besan Ladoo", "besan laddu|gram flour ladoo", "vegetarian", false, 420, 8, 52, 20, 3, 1, "piece", 40, "sweet"],
  ["rava-ladoo", "Rava Ladoo", "Rava Ladoo", "sooji ladoo|semolina laddu", "vegetarian", false, 410, 5, 55, 19, 2, 1, "piece", 40, "sweet"],
  ["til-ladoo", "Til Ladoo", "Til Ladoo", "sesame ladoo|til laddu", "vegetarian", true, 450, 8, 48, 26, 5, 1, "piece", 35, "sweet"],
  ["gajar-halwa", "Gajar Halwa", "Gajar Halwa", "carrot halwa|gajrela", "vegetarian", false, 280, 3, 35, 14, 2, 1, "katori", 100, "sweet"],
  ["sooji-halwa", "Sooji Halwa", "Sooji Halwa", "rava halwa|sheera", "vegetarian", false, 350, 4, 48, 16, 1, 1, "katori", 100, "sweet"],
  ["atta-halwa", "Atta Halwa", "Atta Halwa", "wheat halwa|kada prasad", "vegetarian", false, 400, 5, 50, 20, 3, 1, "katori", 100, "sweet"],
  ["kheer", "Kheer", "Kheer", "rice kheer|payasam|firni", "vegetarian", false, 140, 4, 20, 5, 0, 1, "katori", 150, "sweet"],
  ["payasam", "Payasam", "Payasam", "semiya payasam|kheer", "vegetarian", false, 150, 3, 24, 5, 0, 1, "katori", 150, "sweet"],
  ["shrikhand", "Shrikhand", "Shrikhand", "srikhand|sweet yogurt", "vegetarian", false, 220, 6, 30, 8, 0, 1, "katori", 100, "sweet"],
  ["peda", "Peda", "Peda", "mathura peda|milk peda", "vegetarian", false, 380, 7, 55, 15, 1, 1, "piece", 40, "sweet"],
  ["barfi", "Barfi", "Barfi", "burfi|milk barfi", "vegetarian", false, 400, 6, 55, 18, 1, 1, "piece", 30, "sweet"],
  ["rasmalai", "Rasmalai", "Rasmalai", "ras malai|rasmalai", "vegetarian", false, 200, 5, 25, 9, 0, 1, "piece", 80, "sweet"],
  ["malpua", "Malpua", "Malpua", "malpura|fried pancake sweet", "vegetarian", false, 350, 5, 45, 17, 1, 1, "piece", 60, "sweet"],
  ["chikki", "Chikki", "Chikki", "peanut chikki|gud papdi", "vegetarian", true, 450, 8, 55, 22, 4, 1, "piece", 30, "sweet"],
  ["modak", "Modak", "Modak", "ukadiche modak|steamed modak", "vegetarian", false, 300, 4, 45, 12, 1, 1, "piece", 50, "sweet"],
  ["kulfi", "Kulfi", "Kulfi", "malai kulfi|ice cream", "vegetarian", false, 200, 4, 25, 10, 0, 1, "serving", 100, "sweet"],
  ["sandesh", "Sandesh", "Sandesh", "bengali sandesh|sondesh", "vegetarian", false, 250, 7, 35, 9, 0, 1, "piece", 40, "sweet"],
  ["cham-cham", "Cham Cham", "Cham Cham", "chomchom|chamcham", "vegetarian", false, 210, 4, 40, 4, 0, 1, "piece", 60, "sweet"],
  ["mysore-pak", "Mysore Pak", "Mysore Pak", "mysore pa|ghee sweet", "vegetarian", false, 480, 4, 45, 32, 0, 1, "piece", 30, "sweet"],
  ["badam-barfi", "Badam Barfi", "Badam Barfi", "almond barfi|badam burfi", "vegetarian", false, 430, 8, 45, 24, 3, 1, "piece", 30, "sweet"],

  // --- beverages ---------------------------------------------------
  ["masala-chai", "Masala Chai", "Chai", "tea|chai with milk|adrak chai", "vegetarian", false, 60, 2, 8, 2, 0, 1, "cup", 150, "drink"],
  ["filter-coffee", "Filter Coffee", "Kaapi", "south indian coffee|coffee", "vegetarian", false, 55, 2, 7, 2, 0, 1, "cup", 150, "drink"],
  ["black-coffee", "Black Coffee", "Coffee", "plain coffee|americano", "vegan", true, 2, 0.2, 0, 0, 0, 1, "cup", 200, "drink"],
  ["green-tea", "Green Tea", "Green Tea", "green tea|herbal tea", "vegan", true, 1, 0, 0, 0, 0, 1, "cup", 200, "drink"],
  ["sweet-lassi", "Sweet Lassi", "Lassi", "lassi|meethi lassi", "vegetarian", false, 90, 3, 12, 3, 0, 1, "glass", 250, "drink"],
  ["salted-lassi", "Salted Lassi", "Namkeen Lassi", "salt lassi|namkeen lassi", "vegetarian", false, 50, 3, 5, 2, 0, 1, "glass", 250, "drink"],
  ["chaas", "Chaas", "Chaas", "buttermilk|mattha|sambharam", "vegetarian", false, 40, 3, 3, 2, 0, 1, "glass", 250, "drink"],
  ["nimbu-pani", "Nimbu Pani", "Nimbu Pani", "lemonade|shikanji|lemon water", "vegan", true, 25, 0.2, 6, 0, 0, 1, "glass", 250, "drink"],
  ["coconut-water", "Coconut Water", "Nariyal Pani", "tender coconut|nariyal pani", "vegan", true, 19, 0.7, 3.7, 0.2, 1, 1, "glass", 250, "drink"],
  ["jaljeera", "Jaljeera", "Jaljeera", "jal jira|jeera water", "vegan", true, 20, 0.5, 4, 0, 0, 1, "glass", 250, "drink"],
  ["mango-shake", "Mango Shake", "Mango Shake", "aam shake|mango milkshake", "vegetarian", false, 110, 3, 20, 2, 1, 1, "glass", 250, "drink"],
  ["rose-milk", "Rose Milk", "Rose Milk", "gulab milk|rose milkshake", "vegetarian", false, 90, 3, 12, 3, 0, 1, "glass", 250, "drink"],
  ["badam-milk", "Badam Milk", "Badam Doodh", "almond milk|badam doodh", "vegetarian", false, 100, 4, 12, 4, 1, 1, "glass", 250, "drink"],
  ["sugarcane-juice", "Sugarcane Juice", "Ganne Ka Ras", "ganne ka ras|sugarcane", "vegan", true, 70, 0, 18, 0, 0, 1, "glass", 250, "drink"],
  ["thandai", "Thandai", "Thandai", "thandai|holi drink", "vegetarian", false, 130, 4, 15, 5, 1, 1, "glass", 250, "drink"],
  ["aam-panna", "Aam Panna", "Aam Panna", "raw mango drink|kairi panha", "vegan", true, 60, 0.3, 15, 0, 0, 1, "glass", 250, "drink"],
  ["watermelon-juice", "Watermelon Juice", "Tarbooz Juice", "tarbooz juice|watermelon", "vegan", true, 30, 0.6, 8, 0.2, 0.4, 1, "glass", 250, "drink"],
  ["orange-juice", "Orange Juice", "Santra Juice", "santra juice|mosambi juice", "vegan", true, 45, 0.7, 10, 0.2, 0.2, 1, "glass", 250, "drink"],
  ["masala-milk", "Masala Milk", "Masala Doodh", "spiced milk|masala doodh", "vegetarian", false, 90, 3, 11, 3, 0, 1, "glass", 250, "drink"],

  // --- accompaniments, chutneys & basics ---------------------------
  ["curd", "Curd", "Dahi", "yogurt|dahi|plain curd", "vegetarian", false, 60, 3.2, 4.7, 3.3, 0, 1, "katori", 150, "side"],
  ["raita", "Raita", "Raita", "boondi raita|cucumber raita|dahi raita", "vegetarian", false, 70, 3, 5, 4, 0, 1, "katori", 150, "side"],
  ["boondi-raita", "Boondi Raita", "Boondi Raita", "boondi raita|bundi raita", "vegetarian", false, 110, 3, 10, 6, 0, 1, "katori", 150, "side"],
  ["cucumber-raita", "Cucumber Raita", "Kheera Raita", "kheera raita|cucumber yogurt", "vegetarian", false, 55, 2.5, 5, 2.5, 0, 1, "katori", 150, "side"],
  ["papad", "Papad", "Papad", "papadum|poppadom|appalam", "vegetarian", true, 380, 20, 56, 6, 3, 1, "piece", 15, "side"],
  ["masala-papad", "Masala Papad", "Masala Papad", "masala papad|papad chaat", "vegetarian", true, 400, 20, 55, 8, 3, 1, "piece", 20, "side"],
  ["pickle", "Mango Pickle", "Achar", "achaar|mango achar|pickle", "vegan", true, 130, 2, 12, 8, 3, 1, "tbsp", 15, "side"],
  ["lemon-pickle", "Lemon Pickle", "Nimbu Achar", "nimbu achar|lemon achar", "vegan", true, 120, 1, 14, 7, 3, 1, "tbsp", 15, "side"],
  ["mint-chutney", "Mint Chutney", "Pudina Chutney", "pudina chutney|green chutney", "vegan", true, 60, 2, 9, 2, 3, 1, "tbsp", 20, "side"],
  ["tamarind-chutney", "Tamarind Chutney", "Imli Chutney", "imli chutney|sweet chutney", "vegan", true, 150, 1, 38, 0, 2, 1, "tbsp", 20, "side"],
  ["tomato-chutney", "Tomato Chutney", "Tamatar Chutney", "tomato chutney|red chutney", "vegan", true, 80, 2, 12, 3, 2, 1, "tbsp", 20, "side"],
  ["coconut-chutney", "Coconut Chutney", "Nariyal Chutney", "coconut chutney|thengai chutney", "vegan", true, 120, 3, 8, 9, 4, 1, "tbsp", 30, "side"],
  ["garlic-chutney", "Garlic Chutney", "Lehsun Chutney", "lasan chutney|dry garlic chutney", "vegan", true, 180, 4, 20, 10, 4, 1, "tbsp", 20, "side"],
  ["peanut-chutney", "Peanut Chutney", "Mungfali Chutney", "shengdana chutney|peanut chutney", "vegan", true, 200, 8, 12, 15, 4, 1, "tbsp", 30, "side"],
  ["schezwan-chutney", "Schezwan Chutney", "Schezwan", "schezwan sauce|sichuan chutney", "vegan", true, 150, 2, 15, 9, 2, 1, "tbsp", 20, "side"],
  ["onion-salad", "Onion Salad", "Pyaz Salad", "onion rings|kanda salad", "vegan", false, 40, 1, 8, 0, 1, 1, "katori", 80, "side"],
  ["green-salad", "Green Salad", "Salad", "kheera salad|garden salad", "vegan", true, 25, 1, 4, 0, 1, 1, "katori", 100, "side"],
  ["ghee", "Ghee", "Ghee", "clarified butter|desi ghee", "vegetarian", false, 900, 0, 0, 100, 0, 1, "tsp", 5, "side"],
  ["butter", "Butter", "Makkhan", "makkhan|white butter", "vegetarian", false, 720, 1, 0, 80, 0, 1, "tsp", 5, "side"],
  ["chunda", "Chunda", "Chundo", "sweet mango relish|chundo", "vegan", true, 250, 1, 62, 0, 1, 1, "tbsp", 20, "side"],
  ["paneer-raw", "Paneer", "Paneer", "cottage cheese|fresh paneer", "vegetarian", false, 265, 18, 1.2, 21, 0, 1, "serving", 50, "ingredient"],
  ["soya-chunks-dry", "Soya Chunks", "Soya", "soya granules|meal maker", "vegan", true, 345, 52, 33, 0.5, 13, 1, "serving", 25, "ingredient"],
  ["tofu", "Tofu", "Tofu", "bean curd|soy paneer", "vegan", true, 76, 8, 2, 4.8, 1, 1, "serving", 100, "ingredient"],
  ["besan", "Besan", "Besan", "gram flour|chickpea flour", "vegan", true, 387, 22, 58, 7, 10, 1, "tbsp", 10, "ingredient"],
  ["oats", "Oats", "Oats", "rolled oats|oatmeal", "vegan", true, 389, 17, 66, 7, 10, 1, "serving", 40, "ingredient"],
  ["muesli", "Muesli", "Muesli", "granola|muesli", "vegetarian", false, 400, 10, 65, 10, 8, 1, "serving", 50, "ingredient"],
  ["toned-milk", "Toned Milk", "Doodh", "milk|doodh", "vegetarian", false, 60, 3, 5, 3, 0, 1, "glass", 200, "ingredient"],
  ["almonds", "Almonds", "Badam", "badam|almond", "vegan", true, 580, 21, 22, 50, 12, 10, "piece", 12, "ingredient"],
  ["walnuts", "Walnuts", "Akhrot", "akhrot|walnut", "vegan", true, 654, 15, 14, 65, 7, 2, "piece", 10, "ingredient"],
  ["dates", "Dates", "Khajur", "khajur|date", "vegan", true, 280, 2, 75, 0.4, 8, 2, "piece", 16, "ingredient"],
  ["banana", "Banana", "Kela", "kela|banana", "vegan", true, 89, 1.1, 23, 0.3, 2.6, 1, "piece", 120, "ingredient"],
  ["apple", "Apple", "Seb", "seb|apple", "vegan", true, 52, 0.3, 14, 0.2, 2.4, 1, "piece", 180, "ingredient"],
  ["mango", "Mango", "Aam", "aam|mango", "vegan", true, 60, 0.8, 15, 0.4, 1.6, 1, "piece", 200, "ingredient"],
  ["orange", "Orange", "Santra", "santra|mosambi|sweet lime", "vegan", true, 47, 0.9, 12, 0.1, 2.4, 1, "piece", 150, "ingredient"],

  // --- regional plates & one-pot dishes ----------------------------
  ["puran-poli", "Puran Poli", "Puran Poli", "holige|obbattu|puran puri", "vegetarian", false, 280, 5, 45, 9, 2, 1, "piece", 100, "regional"],
  ["shrikhand-puri", "Shrikhand Puri", "Shrikhand Puri", "shrikhand with puri|festive plate", "vegetarian", false, 320, 5, 42, 15, 2, 1, "plate", 200, "regional"],
  ["litti-chokha", "Litti Chokha", "Litti Chokha", "litti|bihari litti", "vegetarian", true, 230, 6, 30, 9, 3, 1, "plate", 250, "regional"],
  ["dal-bati", "Dal Baati", "Dal Baati", "dal bati churma|bati", "vegetarian", false, 260, 6, 32, 12, 3, 1, "plate", 300, "regional"],
  ["makki-roti-saag", "Makki Roti with Saag", "Makki Roti", "makki di roti|sarson saag plate", "vegetarian", false, 240, 5, 30, 11, 4, 1, "plate", 250, "regional"],
  ["pav-bhaji-plate", "Pav Bhaji Plate", "Pav Bhaji", "pav bhaji with 2 pav|bhaji plate", "vegetarian", false, 180, 4, 22, 8, 4, 1, "plate", 400, "regional"],
  ["rajma-chawal", "Rajma Chawal", "Rajma Chawal", "rajma rice|kidney bean rice", "vegan", true, 150, 6, 24, 3, 5, 1, "plate", 400, "regional"],
  ["kadhi-chawal", "Kadhi Chawal", "Kadhi Chawal", "kadhi rice|kadhi chawal", "vegetarian", false, 130, 4, 21, 4, 1, 1, "plate", 400, "regional"],
  ["chole-chawal", "Chole Chawal", "Chole Chawal", "chana rice|chole rice", "vegan", true, 145, 6, 24, 4, 5, 1, "plate", 400, "regional"],
  ["sambar-rice", "Sambar Rice", "Sambar Sadam", "sambar sadam|sambar chawal", "vegetarian", true, 120, 4, 21, 2, 3, 1, "plate", 400, "regional"],
  ["rasam-rice", "Rasam Rice", "Rasam Sadam", "rasam chawal|rasam sadam", "vegan", true, 100, 3, 19, 1, 2, 1, "plate", 400, "regional"],
  ["curd-rice-plate", "Curd Rice Plate", "Thayir Sadam", "curd rice bowl|dahi chawal plate", "vegetarian", false, 120, 3, 19, 3, 1, 1, "plate", 350, "regional"],
];

export const FOOD_SEED: FoodSeedRow[] = R.map(
  (
    [
      slug,
      name,
      localName,
      aliases,
      dishClass,
      jainFriendly,
      calories,
      protein,
      carbs,
      fat,
      fiber,
      portionValue,
      portionUnit,
      portionGrams,
      category,
      sourceOverride,
    ],
    index,
  ) => {
    const perPortion = (calories * portionGrams) / 100;
    const low = Math.max(1, Math.round(perPortion * 0.75));
    return {
      slug,
      name,
      local_name: localName && localName !== name ? localName : null,
      aliases: aliases.split("|").map((alias) => alias.trim()).filter(Boolean),
      dish_class: dishClass,
      jain_friendly: jainFriendly,
      category,
      per_100g: {
        calories,
        protein_g: protein,
        carbs_g: carbs,
        fat_g: fat,
        fiber_g: fiber,
      },
      default_portion: {
        value: portionValue,
        unit: portionUnit,
        grams: portionGrams,
      },
      // Plausible band for the default portion: cooking fat and portion size
      // swing a home recipe either way, so the band is deliberately wide.
      kcal_range: {
        min: low,
        max: Math.max(low + 1, Math.round(perPortion * 1.3)),
      },
      reference_code: `THALI-${String(index + 1).padStart(3, "0")}`,
      source: sourceOverride ?? FOOD_SEED_SOURCE,
    } satisfies FoodSeedRow;
  },
);

/** Rows per category, used by the log screen and the README. */
export function seedCategoryCounts(rows: FoodSeedRow[] = FOOD_SEED): Record<string, number> {
  return rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.category] = (counts[row.category] ?? 0) + 1;
    return counts;
  }, {});
}
