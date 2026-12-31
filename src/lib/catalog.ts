import type { CraftCategory, ProductStatus, VisualKey } from '../types/store';

export const HERO_IMAGE_URL = '/src/assets/images/hero_craft_atelier_1798728689765.jpg';

export interface SeedProductInput {
  id: string;
  sku: string;
  title: string;
  category: CraftCategory;
  makerName: string;
  origin: string;
  description: string;
  materials: string;
  dimensions: string;
  priceCents: number; // Stored in INR paise (100 paise = ₹1)
  stock: number;
  lowStockThreshold: number;
  leadTime: string;
  imageUrl: string;
  visualKey: VisualKey;
  editionLabel: string;
  status: ProductStatus;
  featured: boolean;
}

export const STUDIO_CATALOG: SeedProductInput[] = [
  {
    id: 'kuro-indigo-vessel',
    sku: 'CER-IND-01',
    title: 'Jaipur Indigo Ash Vessel',
    category: 'Ceramics',
    makerName: 'Kumhar Collective',
    origin: 'Jaipur, Rajasthan',
    description:
      'Wheel-thrown in iron-rich stoneware and fired with a deep cobalt-indigo wood ash glaze inspired by Rajasthani indigo vats. Each vessel carries natural mineral speckling across its matte silhouette and is watertight for fresh or dried florals.',
    materials: 'Local iron stoneware, natural cobalt-ash matte glaze',
    dimensions: '22 cm H × 17 cm Ø · 1.4 kg',
    priceCents: 485000, // ₹4,850
    stock: 9,
    lowStockThreshold: 4,
    leadTime: 'Dispatches in 2–3 days via Blue Dart',
    imageUrl: '/src/assets/images/product_indigo_vessel_1798728688669.jpg',
    visualKey: 'photo',
    editionLabel: 'Small Batch',
    status: 'active',
    featured: true,
  },
  {
    id: 'carved-walnut-tray',
    sku: 'WDW-WAL-02',
    title: 'Kashmiri Walnut Serving Tray',
    category: 'Woodwork',
    makerName: 'Chinar Woodcraft',
    origin: 'Srinagar, Jammu & Kashmir',
    description:
      'Milled from seasoned Himalayan walnut and shaped by hand with fine gouges along the inner wall. A flush solid brass butterfly key reinforces the grain line and deepens with everyday chai and festive hosting.',
    materials: 'Seasoned Kashmiri walnut, brushed solid brass, beeswax polish',
    dimensions: '42 cm × 24 cm × 3.2 cm · 1.1 kg',
    priceCents: 360000, // ₹3,600
    stock: 6,
    lowStockThreshold: 3,
    leadTime: 'Dispatches in 2–4 days via Delhivery',
    imageUrl: '/src/assets/images/product_walnut_tray_1798728690798.jpg',
    visualKey: 'photo',
    editionLabel: 'Numbered Run',
    status: 'active',
    featured: true,
  },
  {
    id: 'indigo-selvedge-runner',
    sku: 'TEX-LIN-03',
    title: 'Bhuj Handloom Indigo Runner',
    category: 'Textiles',
    makerName: 'Kutch Bunkar Guild',
    origin: 'Bhuj, Gujarat',
    description:
      'Handwoven on traditional pit looms using unbleached rain-fed flax and cotton yarns with a single natural indigo selvedge border. Washed gently to achieve a crisp, breathable drape suited to Indian dining rooms year-round.',
    materials: 'Handspun flax-cotton blend, natural indigo vat-dyed warp',
    dimensions: '240 cm × 42 cm · 310 gsm',
    priceCents: 245000, // ₹2,450
    stock: 14,
    lowStockThreshold: 5,
    leadTime: 'Dispatches in 1–2 days pan-India',
    imageUrl: '/src/assets/images/product_linen_runner_1798728690633.jpg',
    visualKey: 'photo',
    editionLabel: 'In Stock',
    status: 'active',
    featured: true,
  },
  {
    id: 'ash-pourover-set',
    sku: 'CER-POU-04',
    title: 'Khurja Speckled Pour-Over Set',
    category: 'Ceramics',
    makerName: 'Mitti & Kiln Studio',
    origin: 'Khurja, Uttar Pradesh',
    description:
      'A balanced 450 ml stoneware server accompanied by two handleless kulhad-inspired tasting tumblers. Thrown slightly thicker at the base to retain warmth during Chikmagalur filter coffee mornings, finished in a lead-free ash glaze.',
    materials: 'Speckled Khurja stoneware, lead-free satin ash glaze',
    dimensions: 'Carafe 13 cm H · Tumblers 7 cm H × 180 ml',
    priceCents: 295000, // ₹2,950
    stock: 3,
    lowStockThreshold: 4,
    leadTime: 'Dispatches in 3–4 days pan-India',
    imageUrl: '/src/assets/images/product_stoneware_mugs_1798728691255.jpg',
    visualKey: 'photo',
    editionLabel: 'Low Stock',
    status: 'active',
    featured: true,
  },
  {
    id: 'forged-brass-candelabra',
    sku: 'MTL-BRS-05',
    title: 'Moradabad Brass Taper Stand',
    category: 'Metalwork',
    makerName: 'Peetal Foundry',
    origin: 'Moradabad, Uttar Pradesh',
    description:
      'Hand-forged solid brass arms riveted cleanly onto a blackened iron base with subtle hammer marks. Paired with two hand-dipped unbleached beeswax taper candles—crafted to sit effortlessly on dining consoles or Diwali tables.',
    materials: 'Unlacquered brushed peetal (brass), blackened iron, pure beeswax',
    dimensions: '21 cm H × 16 cm W × 7 cm D · 1.25 kg',
    priceCents: 420000, // ₹4,200
    stock: 5,
    lowStockThreshold: 3,
    leadTime: 'Dispatches in 3–4 days via Blue Dart',
    imageUrl: '/src/assets/images/product_brass_candelabra_1798728691126.jpg',
    visualKey: 'photo',
    editionLabel: 'Limited Run',
    status: 'active',
    featured: false,
  },
  {
    id: 'atelier-glaze-folio',
    sku: 'EDN-GLZ-06',
    title: 'Karigar Glaze & Khadi Study Box',
    category: 'Editions',
    makerName: 'Kiln & Loom Archive',
    origin: 'Bengaluru, Karnataka',
    description:
      'A curated study box containing six kiln-fired Indian ceramic glaze tiles alongside swatches of handloom khadi and oiled Kashmiri walnut. Created for interior architects, studios, and families planning custom table settings.',
    materials: '6 stoneware glaze tiles, khadi swatch, walnut chip, archival sleeve',
    dimensions: '24 cm × 18 cm × 4 cm · 680 g',
    priceCents: 95000, // ₹950
    stock: 22,
    lowStockThreshold: 6,
    leadTime: 'Dispatches next business day',
    imageUrl: '',
    visualKey: 'glaze_sampler',
    editionLabel: 'Trade Sample',
    status: 'active',
    featured: false,
  },
];

export const INITIAL_DEMO_REVIEWS = [
  {
    productId: 'kuro-indigo-vessel',
    authorName: 'Ananya Nair',
    rating: 5,
    title: 'Stunning depth during monsoon afternoons',
    body: 'The Jaipur indigo glaze shifts subtly from charcoal to deep slate blue in natural light. Arrived in Kochi double-boxed with zero breakage.',
    verifiedPurchase: true,
  },
  {
    productId: 'carved-walnut-tray',
    authorName: 'Rohan Kulkarni',
    rating: 5,
    title: 'True Kashmiri handwork, heavy and balanced',
    body: 'The fine chisel marks along the rim and the brass butterfly key look remarkable. We use it for evening masala chai when guests come over in Pune.',
    verifiedPurchase: true,
  },
  {
    productId: 'indigo-selvedge-runner',
    authorName: 'Meera Deshmukh',
    rating: 5,
    title: 'Substantial handloom texture with crisp drape',
    body: 'Thick Bhuj weave that lays flat right out of the cotton pouch. Survived a gentle cold wash effortlessly and feels softer each week.',
    verifiedPurchase: true,
  },
  {
    productId: 'ash-pourover-set',
    authorName: 'Vikramaditya Rao',
    rating: 4,
    title: 'Perfect proportions for morning coffee rituals',
    body: 'The spout pours cleanly with no dripping. The handleless tumblers stay comfortable to hold even with hot Chikmagalur brew.',
    verifiedPurchase: true,
  },
  {
    productId: 'forged-brass-candelabra',
    authorName: 'Priya Menon',
    rating: 5,
    title: 'Heirloom Moradabad brass without loud polish',
    body: 'Refreshing to find quiet, architectural Indian brassware. The included beeswax tapers were a thoughtful touch for our housewarming.',
    verifiedPurchase: true,
  },
];
