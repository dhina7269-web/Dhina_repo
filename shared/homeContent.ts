/**
 * The home page's own texts and pictures that can be changed in
 * Admin → Site content → Home page.
 *
 * The page has two versions, desktop and mobile, that never affect each other.
 * Every field has its original text here. The database and the published
 * home-content.json hold, per version, only what someone changed, so an empty
 * file means "the page as designed". The admin form is drawn from this list.
 */
export type HomeField = {
  key: string;
  label: string;
  /** The original text, picture path or YouTube id. */
  value: string;
  kind?: "text" | "long" | "image" | "youtube";
  /** Only seen on this kind of screen; left out = both. */
  on?: "computer" | "phone";
  hint?: string;
  /** May be left empty; for the others, empty means "use the original". */
  optional?: boolean;
  /** Takes the whole row in the admin form. */
  wide?: boolean;
  max?: number;
};
export type HomeSection = { id: string; title: string; note: string; fields: HomeField[] };

const words = (key: string, label: string, value: string, extra: Partial<HomeField> = {}): HomeField => ({ key, label, value, max: 80, ...extra });
const long = (key: string, label: string, value: string, extra: Partial<HomeField> = {}): HomeField => ({ key, label, value, kind: "long", max: 300, ...extra });

export const HOME_SECTIONS: HomeSection[] = [
  {
    id: "hero",
    title: "Top of the page",
    note: "The small line above the banner headline and the four facts under it. Headlines and pictures are in the banner slides above.",
    fields: [
      words("hero.eyebrow", "Small line above the headline", "CHENNAI · INDIA · EST. 2012"),
      words("facts.1", "Fact 1", "Established 2012", { max: 40 }),
      words("facts.2", "Fact 2", "46 product categories", { max: 40 }),
      words("facts.3", "Fact 3", "Made in India", { max: 40 }),
      words("facts.4", "Fact 4", "Export up to 20%", { max: 40 }),
    ],
  },
  {
    id: "why",
    title: "Why OPRL",
    note: "The introduction and three reasons.",
    fields: [
      words("why.eyebrow", "Small heading", "WHY OPRL"),
      words("why.heading1", "Heading, first line", "Built around your"),
      words("why.heading2", "Heading, second line", "laboratory needs."),
      long("why.text", "Introduction", "Oprl Biosciences supplies research and laboratory products to institutional buyers. The catalogue brings together teaching kits, assay kits, reagents and lab equipment."),
      { key: "why.image", label: "Background picture", value: "/images/why-bubbles.webp", kind: "image", on: "computer" },
      words("why.1.title", "Reason 1", "Product range"),
      long("why.1.text", "Reason 1 text", "46 categories, from molecular biology to electrophoresis equipment."),
      words("why.2.title", "Reason 2", "Made in India"),
      long("why.2.text", "Reason 2 text", "Country of origin is shown in product data where supplied."),
      words("why.3.title", "Reason 3", "Quote-led supply"),
      long("why.3.text", "Reason 3 text", "Share the product and requirements to request a quotation."),
    ],
  },
  {
    id: "categories",
    title: "Browse by category",
    note: "The category tiles themselves come from Catalogue → Categories.",
    fields: [
      words("categories.eyebrow", "Small heading", "FIND YOUR FIELD"),
      words("categories.heading", "Heading", "Browse by category"),
    ],
  },
  {
    id: "range",
    title: "Our range (Science, well supplied)",
    note: "Three cards over the moving blue background.",
    fields: [
      words("range.eyebrow", "Small heading", "Our range"),
      words("range.heading", "Heading", "Science, well supplied", { hint: "Every word after the first is shown in the accent colour." }),
      long("range.text", "Introduction", "Everything your lab needs from one source, with the capacity to meet bulk orders for institutions, colleges and laboratories.", { wide: true }),
      words("range.1.title", "Card 1", "Equipment for every bench"),
      long("range.1.text", "Card 1 text", "Electrophoresis systems, power supplies, blotting apparatus and labware, built for everyday lab work."),
      { key: "range.1.image", label: "Card 1 picture", value: "/images/lab-microscopes-800.webp", kind: "image" },
      words("range.2.title", "Card 2", "One trusted source"),
      long("range.2.text", "Card 2 text", "Biotech kits, teaching kits, reagents and equipment from Chennai, under the Orange brand."),
      { key: "range.2.image", label: "Card 2 picture", value: "/images/home-why-oprl.webp", kind: "image", on: "phone", hint: "Computers show the company film on this card instead." },
      words("range.3.title", "Card 3", "For research and diagnostics"),
      long("range.3.text", "Card 3 text", "ELISA kits, extraction kits and reagents for research, diagnostics and education."),
      { key: "range.3.image", label: "Card 3 picture", value: "/images/lab-analyzer-800.webp", kind: "image" },
    ],
  },
  {
    id: "steps",
    title: "A clearer way to source",
    note: "The four circles that split apart while scrolling.",
    fields: [
      words("steps.eyebrow", "Small heading", "A CLEARER WAY TO SOURCE"),
      words("steps.heading", "Heading", "Search. Compare. Connect. Quote."),
      words("steps.1.title", "Step 1", "Search", { max: 24 }),
      long("steps.1.text", "Step 1 text", "Find products by name, category or catalogue number.", { max: 120 }),
      words("steps.2.title", "Step 2", "Compare", { max: 24 }),
      long("steps.2.text", "Step 2 text", "Review the specifications and available product information.", { max: 120 }),
      words("steps.3.title", "Step 3", "Connect", { max: 24 }),
      long("steps.3.text", "Step 3 text", "Tell us your application and requirements.", { max: 120 }),
      words("steps.4.title", "Step 4", "Quote", { max: 24 }),
      long("steps.4.text", "Step 4 text", "Request pricing and supply details from our team.", { max: 120 }),
    ],
  },
  {
    id: "featured",
    title: "Featured products, headings",
    note: "The products on the shelf are chosen in “Featured products” above.",
    fields: [
      words("featured.eyebrow", "Small heading", "SELECTED PRODUCTS"),
      words("featured.heading", "Heading", "Featured products"),
    ],
  },
  {
    id: "videos",
    title: "Product videos",
    note: "Three YouTube videos. Paste the video's link; clear the link to take a video off the page.",
    fields: [
      words("videos.eyebrow", "Small heading", "WATCH · PRODUCT VIDEOS"),
      words("videos.heading", "Heading", "See selected products"),
      { key: "videos.1.id", label: "Video 1 link", value: "oRfK85gPAVA", kind: "youtube", optional: true },
      words("videos.1.title", "Video 1 name", "Pro TechEx-Genomic DNA Extraction from Plant Teaching Kit", { max: 160 }),
      { key: "videos.1.image", label: "Video 1 picture", value: "/images/video-plant-dna.jpg", kind: "image" },
      { key: "videos.2.id", label: "Video 2 link", value: "G-H0NQVkXig", kind: "youtube", optional: true },
      words("videos.2.title", "Video 2 name", "Pro TechEx-Genomic DNA Extraction from Plant Using CTAB Method Teaching Kit", { max: 160 }),
      { key: "videos.2.image", label: "Video 2 picture", value: "/images/video-ctab-dna.jpg", kind: "image" },
      { key: "videos.3.id", label: "Video 3 link", value: "n7Z5-mRB_gI", kind: "youtube", optional: true },
      words("videos.3.title", "Video 3 name", "Pro TechEx-Study of Calf Intestine Alkaline Phosphatase Activity Teaching Kit", { max: 160 }),
      { key: "videos.3.image", label: "Video 3 picture", value: "/images/video-alkaline-phosphatase.jpg", kind: "image" },
    ],
  },
  {
    id: "reviews",
    title: "Customer feedback, headings",
    note: "The reviews themselves are in Site content → Customer reviews.",
    fields: [
      words("reviews.eyebrow", "Small heading", "CUSTOMER FEEDBACK"),
      words("reviews.heading", "Heading", "What they said"),
    ],
  },
  {
    id: "cta",
    title: "Request a quote band",
    note: "The last band before the footer.",
    fields: [
      words("cta.eyebrow", "Small heading", "TELL US WHAT YOU NEED"),
      words("cta.heading1", "Heading, first line", "Looking for a product"),
      words("cta.heading2", "Heading, second line", "or a supply quote?"),
      long("cta.text", "Text", "Share your requirements with Oprl Biosciences."),
      words("cta.button", "Button", "Request a quote", { max: 40 }),
    ],
  },
];

export const DEVICES = ["desktop", "mobile"] as const;
export type Device = (typeof DEVICES)[number];

/** The parts that can change places. "steps" brings Featured products along: they share one animated background. */
export const MOVABLE = ["categories", "range", "steps", "videos", "reviews", "cta"] as const;
export type Movable = (typeof MOVABLE)[number];
/** The parts that can be hidden. The banner itself always stays. */
export const HIDEABLE = ["facts", "why", "categories", "range", "steps", "featured", "videos", "reviews", "cta"] as const;
export type Hideable = (typeof HIDEABLE)[number];
/** The parts whose space above and below can be set; the others fill the screen by themselves. */
export const SPACED = ["categories", "range", "steps", "featured", "videos", "cta"] as const;
export type Spaced = (typeof SPACED)[number];

/** Space in px, per version. Nothing chosen = as designed. */
export const SPACE_SIZES = {
  none: { label: "None", desktop: 0, mobile: 0 },
  small: { label: "Small", desktop: 32, mobile: 20 },
  medium: { label: "Medium", desktop: 64, mobile: 40 },
  large: { label: "Large", desktop: 100, mobile: 64 },
  huge: { label: "Extra large", desktop: 150, mobile: 96 },
} as const;
export type SpaceSize = keyof typeof SPACE_SIZES;
export type Space = { top?: SpaceSize; bottom?: SpaceSize };

export type HomeLayout = {
  order?: Movable[];
  hidden?: Hideable[];
  space?: Partial<Record<Spaced, Space>>;
};

export type HomeSlide = { image: string | null; tone: string; position?: string; title: string; em: string; subtitle: string };

type Version = {
  /** Only the changed fields: key → new value. */
  texts?: Record<string, string>;
  layout?: HomeLayout;
};
/**
 * Published (home-content.json). The desktop banner slides, featured products
 * and announcement have files of their own; the mobile ones are here, and
 * left out while they are the same.
 */
export type HomeContent = {
  desktop?: Version;
  mobile?: Version & { slides?: HomeSlide[]; featured?: string[]; announcement?: string };
};
/** As kept in the database: slides with an id and a hidden mark, featured products by id. */
export type StoredSlide = HomeSlide & { id: number; active: boolean };
export type StoredHome = {
  desktop?: Version;
  mobile?: Version & { slides?: StoredSlide[]; featured?: number[]; announcement?: string };
};

export const HOME_FIELDS = new Map(HOME_SECTIONS.flatMap(s => s.fields.map(f => [f.key, { ...f, section: s.title }] as const)));

/** The 11-character id in a pasted YouTube link (or the id itself); null when there is none. */
export function youtubeId(text: string): string | null {
  const t = text.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  return /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})(?![\w-])/.exec(t)?.[1] ?? null;
}

/** What to store: known fields that differ from the original. Throws with a readable message on a bad value. */
export function cleanTexts(input: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, field] of HOME_FIELDS) {
    const raw = input[key];
    if (raw === undefined) continue;
    let value = raw.trim();
    if (!value && !field.optional) continue;
    if (value && field.kind === "youtube") {
      const id = youtubeId(value);
      if (!id) throw new Error(`${field.label}: this is not a YouTube video link.`);
      value = id;
    }
    if (value && field.kind === "image" && !/^\/images\/[\w.-]+$/.test(value)) throw new Error(`${field.label}: choose the picture again.`);
    if (value.length > (field.max ?? 300)) throw new Error(`${field.label} is too long (at most ${field.max ?? 300} characters).`);
    if (value !== field.value) out[key] = value;
  }
  return out;
}

/** The text to show for a field: the changed one, or the original. */
export const homeText = (texts: Record<string, string> | undefined, key: string): string => texts?.[key] ?? HOME_FIELDS.get(key)?.value ?? "";

/** Every movable part once, in the chosen order. */
export function sectionOrder(layout?: HomeLayout): Movable[] {
  const chosen = (layout?.order ?? []).filter((id, i, all) => MOVABLE.includes(id) && all.indexOf(id) === i);
  return [...chosen, ...MOVABLE.filter(id => !chosen.includes(id))];
}

/** Known values only, and nothing that equals the original page. */
export function cleanLayout(input: HomeLayout): HomeLayout {
  const out: HomeLayout = {};
  const order = sectionOrder(input);
  if (order.some((id, i) => id !== MOVABLE[i])) out.order = order;
  const hidden = HIDEABLE.filter(id => input.hidden?.includes(id));
  if (hidden.length) out.hidden = hidden;
  const space: Partial<Record<Spaced, Space>> = {};
  for (const id of SPACED) {
    const { top, bottom } = input.space?.[id] ?? {};
    const s: Space = { ...(top && top in SPACE_SIZES ? { top } : {}), ...(bottom && bottom in SPACE_SIZES ? { bottom } : {}) };
    if (s.top || s.bottom) space[id] = s;
  }
  if (Object.keys(space).length) out.space = space;
  return out;
}

/** The pictures ("/images/…") both versions use. */
export function homePictures(content: HomeContent | StoredHome | undefined | null): string[] {
  const out: string[] = [];
  for (const d of DEVICES) for (const v of Object.values(content?.[d]?.texts ?? {})) if (v.startsWith("/images/")) out.push(v);
  for (const s of content?.mobile?.slides ?? []) if (s.image) out.push(s.image);
  return out;
}
