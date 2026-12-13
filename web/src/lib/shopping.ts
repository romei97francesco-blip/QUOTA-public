import {
  Apple,
  Baby,
  Bean,
  Beef,
  Beer,
  Bone,
  CakeSlice,
  Candy,
  Carrot,
  Cat,
  Cheese,
  Cherry,
  Citrus,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Dog,
  Drumstick,
  Egg,
  Fish,
  FlaskConical,
  GlassWater,
  Grape,
  Ham,
  IceCreamBowl,
  Lightbulb,
  Milk,
  Notebook,
  Nut,
  PackageOpen,
  Paintbrush,
  PanelsTopLeft,
  Pen,
  PillBottle,
  Popcorn,
  Rows3,
  Salad,
  Sandwich,
  ShoppingBasket,
  Snowflake,
  SoapDispenserDroplet,
  Soup,
  SprayCan,
  Sprout,
  Toilet,
  Triangle,
  WashingMachine,
  Wheat,
  Wine,
  type LucideIcon,
} from 'lucide-react';

export interface ShoppingCategory {
  id: string;
  /** Short label used on chips and section headings. */
  label: string;
  icon: LucideIcon;
  color: string;
  soft: string;
}

export const SHOPPING_CATEGORIES: ShoppingCategory[] = [
  { id: 'produce', label: 'Verdura', icon: Carrot, color: '#5ee6a8', soft: 'rgba(94,230,168,0.14)' },
  { id: 'fresh', label: 'Freschi', icon: Milk, color: '#5cc8ff', soft: 'rgba(92,200,255,0.14)' },
  { id: 'pantry', label: 'Dispensa', icon: Wheat, color: '#ffb86b', soft: 'rgba(255,184,107,0.14)' },
  { id: 'drinks', label: 'Bevande', icon: GlassWater, color: '#8f7dff', soft: 'rgba(143,125,255,0.16)' },
  { id: 'frozen', label: 'Surgelati', icon: Snowflake, color: '#7dd3fc', soft: 'rgba(125,211,252,0.14)' },
  { id: 'home', label: 'Casa', icon: SprayCan, color: '#c9f24d', soft: 'rgba(201,242,77,0.13)' },
  { id: 'personal', label: 'Igiene', icon: SoapDispenserDroplet, color: '#ff8fb1', soft: 'rgba(255,143,177,0.14)' },
  { id: 'other', label: 'Altro', icon: ShoppingBasket, color: '#9aa3b2', soft: 'rgba(154,163,178,0.14)' },
];

const CATEGORY_MAP = new Map(SHOPPING_CATEGORIES.map((category) => [category.id, category]));
const OTHER_CATEGORY = SHOPPING_CATEGORIES[SHOPPING_CATEGORIES.length - 1];

/**
 * Resolves a category id to its display metadata. Unknown ids are treated as
 * custom categories invented by the group, so they keep their own label
 * instead of collapsing into “Altro”.
 */
export function shoppingCategoryOf(id: string): ShoppingCategory {
  const known = CATEGORY_MAP.get(id);
  if (known) return known;
  const label = id.trim();
  if (!label) return OTHER_CATEGORY;
  return {
    id,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    icon: ShoppingBasket,
    color: OTHER_CATEGORY.color,
    soft: OTHER_CATEGORY.soft,
  };
}

/** Built-in categories plus any custom ones present in the given items. */
export function categoriesFor(items: { category: string }[]): ShoppingCategory[] {
  const seen = new Set(SHOPPING_CATEGORIES.map((category) => category.id));
  const custom: ShoppingCategory[] = [];
  for (const item of items) {
    const id = item.category;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    custom.push(shoppingCategoryOf(id));
  }
  return [...SHOPPING_CATEGORIES, ...custom];
}

/** Lowercase, accent-free, punctuation-free form used by the inference rules. */
function plain(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function has(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

const CATEGORY_RULES: { terms: string[]; category: string }[] = [
  // Packaging and tableware are household items even when the name mentions
  // freezing or a vegetable (e.g. “Sacchetti per congelatore”, “Tovaglioli”).
  { terms: ['tovagliol', 'sacchett'], category: 'home' },
  // Explicit frozen products win over their ingredient name.
  { terms: ['surgel', 'congelat'], category: 'frozen' },
  { terms: ['patatine da forno'], category: 'frozen' },
  // Peanut butter is a pantry staple, not a fresh dairy product.
  { terms: ['burro di arachidi', 'crema di arachidi'], category: 'pantry' },
  {
    terms: [
      'banana', 'mela', 'pera', 'arancia', 'limone', 'mandarino', 'uva', 'cilieg', 'fragol',
      'frutta', 'kiwi', 'pesca', 'albicocc', 'avocado', 'melone', 'anguria',
    ],
    category: 'produce',
  },
  {
    terms: [
      'insalat', 'lattuga', 'rucola', 'pomodor', 'carot', 'zucchin', 'melanzan', 'patat',
      'cipoll', 'aglio', 'verdur', 'broccol', 'spinac', 'cavol', 'funghi', 'basilico',
      'prezzemolo', 'sedano', 'finocchi', 'peperon',
    ],
    category: 'produce',
  },
  {
    terms: [
      'latte', 'yogurt', 'burro', 'panna', 'mozzarell', 'parmigian', 'formaggio', 'ricotta',
      'uova', 'uovo', 'albume', 'impanat', 'sottilett', 'stracchino', 'philadelphia', 'gorgonzola', 'pecorino',
    ],
    category: 'fresh',
  },
  {
    terms: [
      'pollo', 'tacchino', 'carne', 'manzo', 'maiale', 'bistecca', 'prosciutto', 'salame',
      'speck', 'mortadella', 'affettat', 'salsicc', 'wurstel', 'hamburger',
    ],
    category: 'fresh',
  },
  {
    terms: ['pesce', 'tonno', 'salmone', 'merluzzo', 'gamber', 'sardina', 'vongole', 'calamari'],
    category: 'fresh',
  },
  {
    terms: ['pane', 'bauletto', 'focaccia', 'cornetto', 'brioche', 'piadina', 'cracker', 'tramezzino', 'panino'],
    category: 'pantry',
  },
  {
    terms: ['pasta', 'farina', 'riso', 'avena', 'cereali', 'lievito', 'semola', 'gnocchi', 'cous cous'],
    category: 'pantry',
  },
  { terms: ['fagiol', 'ceci', 'lenticch', 'legumi', 'mais'], category: 'pantry' },
  { terms: ['marmellata', 'confettura', 'miele', 'nutella', 'crema spalmabile'], category: 'pantry' },
  {
    terms: ['biscott', 'frollin', 'cioccolat', 'caramell', 'torta', 'dolce', 'merendina', 'wafer'],
    category: 'pantry',
  },
  { terms: ['patatin', 'popcorn', 'snack', 'taralli', 'grissini'], category: 'pantry' },
  {
    terms: [
      'sugo', 'sughi', 'passata', 'concentrato', 'salsa', 'ketchup', 'maionese', 'aceto', 'olio',
      'sale', 'pepe', 'spezie', 'brodo', 'dado', 'zucchero',
    ],
    category: 'pantry',
  },
  {
    terms: [
      'acqua', 'birra', 'vino', 'prosecco', 'spumante', 'coca', 'cola', 'bibita', 'aranciata',
      'succo', 'bevanda', 'te freddo', 'chinotto', 'monster',
    ],
    category: 'drinks',
  },
  { terms: ['caffe', 'capsul', 'ciald', 'tisana', 'te verde', 'te nero'], category: 'drinks' },
  { terms: ['surgel', 'congelat', 'gelato'], category: 'frozen' },
  {
    terms: [
      'lavatrice', 'bucato', 'ammorbidente', 'lavastoviglie', 'brillantante', 'detersivo',
      'spugna', 'candeggina', 'sgrassatore', 'pulizia', 'decalcificante', 'sacchett',
      'alluminio', 'pellicola', 'carta igien', 'carta igen', 'scottex', 'tovagliol', 'fazzolett',
      'lampadina', 'batteria', 'pila', 'bicchier', 'pirofil', 'wc',
    ],
    category: 'home',
  },
  {
    terms: [
      'shampoo', 'bagnoschiuma', 'sapone', 'doccia', 'dentifric', 'spazzolino', 'deodorante',
      'profumo', 'cotton', 'crema', 'lozione', 'detergente', 'rasoio', 'assorbenti', 'intimo',
    ],
    category: 'personal',
  },
  { terms: ['cane', 'gatto', 'crocchette', 'lettiera', 'animali'], category: 'other' },
  { terms: ['pannolin', 'omogeneizzat', 'baby', 'infanzia'], category: 'other' },
];

/** Best-effort category for a product name typed by the user. */
export function guessCategory(name: string): string {
  const text = plain(name);
  if (!text) return 'other';
  for (const rule of CATEGORY_RULES) {
    if (has(text, rule.terms)) return rule.category;
  }
  return 'other';
}

const ICON_RULES: { terms: string[]; icon: LucideIcon }[] = [
  // Keep the icon consistent with the household category above.
  { terms: ['tovagliol'], icon: PanelsTopLeft },
  { terms: ['sacchett'], icon: PackageOpen },
  { terms: ['burro di arachidi', 'crema di arachidi'], icon: Nut },
  { terms: ['albume'], icon: Egg },
  { terms: ['impanat'], icon: Drumstick },
  { terms: ['sughi'], icon: CookingPot },
  { terms: ['monster'], icon: CupSoda },
  { terms: ['bicchier'], icon: CupSoda },
  { terms: ['carta igen'], icon: Toilet },
  { terms: ['pirofil'], icon: PackageOpen },
  { terms: ['intimo'], icon: SoapDispenserDroplet },
  { terms: ['cotton'], icon: PillBottle },
  { terms: ['olio'], icon: CookingPot },
  { terms: ['ambipur', 'oust'], icon: SprayCan },
  { terms: ['swiffer'], icon: SprayCan },
  { terms: ['banana'], icon: Sprout },
  { terms: ['arancia', 'limone', 'mandarino', 'agrume'], icon: Citrus },
  { terms: ['uva'], icon: Grape },
  { terms: ['cilieg', 'fragol'], icon: Cherry },
  { terms: ['mela', 'pera', 'pesca', 'albicocc', 'kiwi', 'frutta'], icon: Apple },
  { terms: ['insalat', 'lattuga', 'rucola'], icon: Salad },
  { terms: ['carot', 'zucchin', 'verdur', 'broccol', 'spinac', 'cavol', 'ortagg'], icon: Carrot },
  { terms: ['patat'], icon: Bean },
  { terms: ['cipoll', 'aglio', 'porro'], icon: Sprout },
  { terms: ['pomodor', 'passata', 'concentrato', 'sugo', 'salsa', 'ketchup'], icon: CookingPot },
  { terms: ['mozzarell', 'parmigian', 'formaggio', 'pecorino', 'grana', 'ricotta', 'stracchino'], icon: Cheese },
  { terms: ['latte', 'yogurt', 'panna', 'burro'], icon: Milk },
  { terms: ['uova', 'uovo'], icon: Egg },
  { terms: ['pollo', 'tacchino'], icon: Drumstick },
  { terms: ['prosciutto', 'affettat', 'salame', 'speck', 'mortadella'], icon: Ham },
  { terms: ['carne', 'manzo', 'vitello', 'maiale', 'bistecca', 'salsicc'], icon: Beef },
  { terms: ['pesce', 'tonno', 'salmone', 'merluzzo', 'gamber', 'sardina'], icon: Fish },
  { terms: ['pane', 'bauletto', 'focaccia', 'cornetto', 'brioche'], icon: Croissant },
  { terms: ['cracker', 'tramezzino', 'panino', 'piadina'], icon: Sandwich },
  { terms: ['pasta', 'farina', 'riso', 'avena', 'cereali', 'lievito', 'semola'], icon: Wheat },
  { terms: ['fagiol', 'ceci', 'lenticch', 'legumi'], icon: Bean },
  { terms: ['marmellata', 'confettura', 'miele', 'nutella'], icon: CookingPot },
  { terms: ['biscott', 'frollin'], icon: Cookie },
  { terms: ['cioccolat', 'caramell'], icon: Candy },
  { terms: ['torta', 'dolce', 'merendina'], icon: CakeSlice },
  { terms: ['gelato'], icon: IceCreamBowl },
  { terms: ['patatin', 'popcorn', 'snack'], icon: Popcorn },
  { terms: ['surgel', 'congelat'], icon: Snowflake },
  { terms: ['acqua'], icon: GlassWater },
  { terms: ['birra'], icon: Beer },
  { terms: ['vino', 'prosecco', 'spumante'], icon: Wine },
  { terms: ['caffe', 'capsul', 'ciald'], icon: Coffee },
  { terms: ['coca', 'cola', 'bibita', 'aranciata', 'gassata'], icon: CupSoda },
  { terms: ['succo', 'bevanda', 'te freddo'], icon: GlassWater },
  { terms: ['lavatrice', 'bucato', 'ammorbidente'], icon: WashingMachine },
  { terms: ['lavastoviglie', 'brillantante', 'detersivo piatti'], icon: FlaskConical },
  { terms: ['spugna', 'candeggina', 'sgrassatore', 'pulizia', 'decalcificante'], icon: SprayCan },
  { terms: ['carta igien', 'carta igen', 'wc'], icon: Toilet },
  { terms: ['scottex', 'carta cucina'], icon: Rows3 },
  { terms: ['tovagliol', 'fazzolett'], icon: PanelsTopLeft },
  { terms: ['sacchett', 'alluminio', 'pellicola', 'pirofila', 'contenitore'], icon: PackageOpen },
  { terms: ['shampoo', 'bagnoschiuma', 'sapone', 'doccia'], icon: SoapDispenserDroplet },
  { terms: ['dentifric', 'spazzolino'], icon: Paintbrush },
  { terms: ['deodorante', 'profumo'], icon: SprayCan },
  { terms: ['crema', 'lozione', 'detergente viso'], icon: PillBottle },
  { terms: ['cane', 'crocchette cane'], icon: Dog },
  { terms: ['gatto', 'crocchette gatto', 'lettiera'], icon: Cat },
  { terms: ['pannolin', 'omogeneizzat', 'prima infanzia'], icon: Baby },
  { terms: ['lampadina', 'batteria', 'pila'], icon: Lightbulb },
  { terms: ['penna', 'matita'], icon: Pen },
  { terms: ['quaderno', 'taccuino', 'cancelleria'], icon: Notebook },
  { terms: ['osso', 'snack cane'], icon: Bone },
  { terms: ['zuppa', 'minestra', 'brodo'], icon: Soup },
  { terms: ['formaggino', 'sottilett'], icon: Triangle },
  { terms: ['arachid', 'mandorl', 'noci', 'nocciol'], icon: Nut },
];

/** A product-specific icon, falling back to the shopping basket. */
export function productIcon(name: string): LucideIcon {
  const text = plain(name);
  for (const rule of ICON_RULES) {
    if (has(text, rule.terms)) return rule.icon;
  }
  return ShoppingBasket;
}

export interface StarterItem {
  name: string;
  quantity: string;
  category: string;
}

/** The couple's habitual products, mirrored from the previous shopping app. */
export const STARTER_ITEMS: StarterItem[] = [
  // Frutta e verdura
  { name: 'Banane', quantity: '', category: 'produce' },
  { name: 'Cipolla', quantity: '', category: 'produce' },
  { name: 'Insalata', quantity: '', category: 'produce' },
  { name: 'Patate', quantity: '', category: 'produce' },
  // Frigo e freschi
  { name: 'Affettato', quantity: '', category: 'fresh' },
  { name: 'Albume in brik', quantity: '', category: 'fresh' },
  { name: 'Burro', quantity: '', category: 'fresh' },
  { name: 'Fettine di pollo', quantity: '', category: 'fresh' },
  { name: 'Fettine impanate', quantity: '', category: 'fresh' },
  { name: 'Latte', quantity: '', category: 'fresh' },
  { name: 'Mozzarelle light', quantity: '', category: 'fresh' },
  { name: 'Parmigiano', quantity: '', category: 'fresh' },
  { name: 'Parmigiano grattugiato', quantity: '', category: 'fresh' },
  { name: 'Speck cubetti', quantity: '', category: 'fresh' },
  { name: 'Sottilette light', quantity: '', category: 'fresh' },
  { name: 'Uova', quantity: '', category: 'fresh' },
  // Dispensa
  { name: 'Aceto di mele', quantity: '', category: 'pantry' },
  { name: 'Burro di arachidi', quantity: '', category: 'pantry' },
  { name: 'Concentrato pomodoro', quantity: '', category: 'pantry' },
  { name: 'Fagioli in barattolo', quantity: '', category: 'pantry' },
  { name: 'Farina di avena', quantity: '', category: 'pantry' },
  { name: 'Ketchup zero', quantity: '', category: 'pantry' },
  { name: 'Lievito', quantity: '', category: 'pantry' },
  { name: 'Marmellata', quantity: '', category: 'pantry' },
  { name: 'Maionese', quantity: '', category: 'pantry' },
  { name: 'Miele liquido', quantity: '', category: 'pantry' },
  { name: 'Olio EVO', quantity: '', category: 'pantry' },
  { name: 'Pane integrale bauletto', quantity: '', category: 'pantry' },
  { name: 'Pasta sedanini', quantity: '', category: 'pantry' },
  { name: 'Riso', quantity: '', category: 'pantry' },
  { name: 'Sale grosso', quantity: '', category: 'pantry' },
  { name: 'Sughi pronti', quantity: '', category: 'pantry' },
  { name: 'Tonno', quantity: '', category: 'pantry' },
  // Bevande
  { name: 'Acqua', quantity: '', category: 'drinks' },
  { name: 'Caffe capsule lavazza', quantity: '', category: 'drinks' },
  { name: 'Coca zero', quantity: '', category: 'drinks' },
  { name: 'MONSTER ULTRA', quantity: '', category: 'drinks' },
  // Surgelati
  { name: 'Patatine da forno', quantity: '', category: 'frozen' },
  { name: 'Pizze surgelate', quantity: '', category: 'frozen' },
  { name: 'Verdura surgelata', quantity: '', category: 'frozen' },
  // Casa
  { name: 'Alluminio', quantity: '', category: 'home' },
  { name: 'Ammorbidente', quantity: '', category: 'home' },
  { name: 'Bicchieri di carta per il caffè e acqua', quantity: '', category: 'home' },
  { name: 'Brillantante lavastoviglie', quantity: '', category: 'home' },
  { name: 'Carta igenica', quantity: '', category: 'home' },
  { name: 'Detersivo lavatrice', quantity: '', category: 'home' },
  { name: 'Fazzoletti', quantity: '', category: 'home' },
  { name: 'OUST', quantity: '', category: 'home' },
  { name: 'Pirofile alluminio', quantity: '', category: 'home' },
  { name: 'Profumo x wc', quantity: '', category: 'home' },
  { name: 'Sacchetti per congelatore', quantity: '', category: 'home' },
  { name: 'Sacchetti secco con lacci', quantity: '', category: 'home' },
  { name: 'Scottex', quantity: '', category: 'home' },
  { name: 'Tovaglioli', quantity: '', category: 'home' },
  { name: 'Decalcificante', quantity: '', category: 'home' },
  { name: 'Ambipur', quantity: '', category: 'home' },
  { name: 'Sacchetti umido', quantity: '', category: 'home' },
  { name: 'Swiffer ricariche', quantity: '', category: 'home' },
  { name: 'Acchiappa colore', quantity: '', category: 'home' },
  // Igiene personale
  { name: 'Bagno doccia palestra', quantity: '', category: 'personal' },
  { name: 'Bagnoschiuma', quantity: '', category: 'personal' },
  { name: 'Cotton fiocc', quantity: '', category: 'personal' },
  { name: 'Deodorante', quantity: '', category: 'personal' },
  { name: 'Dentifricio', quantity: '', category: 'personal' },
  { name: 'Sapone liquido', quantity: '', category: 'personal' },
  { name: 'Shampoo', quantity: '', category: 'personal' },
  { name: 'Intimo rinfrescante', quantity: '', category: 'personal' },
];
