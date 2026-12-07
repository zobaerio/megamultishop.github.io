import { Product } from "@/types";

const productNames: Record<string, string[]> = {
  electronics: [
    "Wireless Bluetooth Earbuds Pro", "Smart Watch Ultra", "USB-C Fast Charger 65W",
    "Portable Power Bank 20000mAh", "Mechanical Gaming Keyboard", "Wireless Mouse Ergonomic",
    "HD Webcam 1080p", "Bluetooth Speaker Waterproof", "Laptop Stand Adjustable",
    "LED Ring Light 10 inch", "Noise Cancelling Headphones", "Mini Projector HD",
    "Wireless Charging Pad", "Smart Home Hub", "Digital Voice Recorder",
    "USB Flash Drive 128GB", "HDMI Cable 4K", "Screen Protector Tempered Glass",
    "Phone Gimbal Stabilizer", "Action Camera 4K",
  ],
  fashion: [
    "Premium Cotton T-Shirt", "Slim Fit Denim Jeans", "Casual Sneakers",
    "Leather Belt Classic", "Aviator Sunglasses UV400", "Cotton Polo Shirt",
    "Running Shoes Breathable", "Woven Scarf Premium", "Canvas Backpack",
    "Formal Dress Shirt", "Jogger Pants Slim", "Baseball Cap Adjustable",
    "Winter Jacket Warm", "Linen Shorts Casual", "Silk Tie Classic",
    "Ankle Boots Leather", "Sports Bra Comfort", "Yoga Pants High Waist",
    "Denim Jacket Vintage", "Chino Pants Stretch",
  ],
  "home-living": [
    "Bedsheet Set 100% Cotton", "Memory Foam Pillow", "LED Table Lamp",
    "Wall Clock Modern", "Stainless Steel Water Bottle", "Non-Stick Cookware Set",
    "Bamboo Cutting Board", "Scented Candle Soy Wax", "Throw Blanket Fleece",
    "Storage Organizer Box", "Kitchen Knife Set", "Ceramic Dinner Plate Set",
    "Glass Food Container Set", "Vacuum Cleaner Cordless", "Air Purifier HEPA",
    "Smart LED Bulb", "Door Mat Washable", "Curtain Blackout Thermal",
    "Sofa Cushion Cover", "Mop and Bucket Set",
  ],
  beauty: [
    "Face Wash Gentle Cleanser", "Moisturizer SPF 30", "Vitamin C Serum",
    "Hair Oil Argan Organic", "Lipstick Matte Long Lasting", "Eye Shadow Palette",
    "Foundation Liquid Natural", "Face Mask Sheet Pack", "Perfume Eau de Toilette",
    "Nail Polish Set", "Makeup Brush Set 12pc", "Compact Powder Matte",
    "Body Lotion Shea Butter", "Hand Cream Intensive", "Eyeliner Waterproof",
    "Hair Shampoo Keratin", "Conditioner Deep Repair", "Face Toner Rose Water",
    "Sunscreen Gel SPF 50", "Lip Balm Cherry",
  ],
  sports: [
    "Yoga Mat Non-Slip", "Resistance Bands Set", "Dumbbell Set Adjustable",
    "Jump Rope Speed", "Football Official Size", "Cricket Bat English Willow",
    "Badminton Racket Pro", "Swimming Goggles Anti-Fog", "Gym Gloves Ventilated",
    "Sports Water Bottle 1L", "Tennis Ball Pack", "Wrist Sweatband",
    "Ankle Support Brace", "Foam Roller Massage", "Pull Up Bar Doorway",
    "Boxing Gloves 12oz", "Table Tennis Paddle", "Basketball Indoor/Outdoor",
    "Cycling Gloves Gel", "Fitness Tracker Band",
  ],
  books: [
    "Bengali Novel Collection", "English Grammar Guide", "Science Fiction Anthology",
    "Cooking Recipe Book", "Self-Help Best Seller", "History of Bangladesh",
    "Children Story Book", "Math Problem Solver", "Business Strategy Guide",
    "Poetry Collection Bengali", "Travel Guide Asia", "Art & Drawing Tutorial",
    "Programming Basics Python", "Motivational Stories", "Religious Studies",
    "Dictionary English-Bengali", "Comics Manga Vol 1", "Photography Handbook",
    "Health & Wellness Guide", "Economics Textbook",
  ],
  groceries: [
    "Basmati Rice Premium 5kg", "Mustard Oil Pure 1L", "Green Tea Organic 100 Bags",
    "Honey Pure Raw 500g", "Mixed Nuts & Dry Fruits 500g", "Whole Wheat Flour 2kg",
    "Turmeric Powder Organic", "Red Chili Powder 200g", "Sugar White 1kg",
    "Salt Iodized 1kg", "Black Pepper Whole 100g", "Cumin Seeds 200g",
    "Coconut Oil Virgin 500ml", "Ghee Pure 500g", "Noodles Instant Pack 10",
    "Coffee Beans Arabica 250g", "Chocolate Dark 70% 200g", "Olive Oil Extra Virgin",
    "Pasta Penne 500g", "Biscuit Digestive Pack",
  ],
  "toys-games": [
    "Building Blocks 500pc Set", "RC Car Off-Road", "Puzzle 1000 Pieces",
    "Board Game Classic", "Stuffed Animal Bear", "Art & Craft Kit Kids",
    "Toy Kitchen Set", "Educational Tablet Kids", "Action Figure Hero",
    "Doll House Miniature", "Card Game Family Pack", "Nerf Blaster Elite",
    "Rubik's Cube Speed", "Science Experiment Kit", "Remote Control Drone Mini",
    "Toy Train Set Electric", "Play Dough 24 Colors", "Magnetic Building Tiles",
    "Water Gun Super Soaker", "Chess Set Wooden",
  ],
};

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateProduct(name: string, category: string, index: number): Product {
  const price = randomBetween(200, 15000);
  const hasDiscount = Math.random() > 0.4;
  const discountPrice = hasDiscount ? Math.round(price * (1 - Math.random() * 0.4)) : undefined;
  const colorIndex = (index * 37 + category.length * 13) % 360;

  return {
    id: `${category}-${index}`,
    name,
    slug: generateSlug(name),
    price,
    discountPrice,
    stock: randomBetween(0, 200),
    category,
    description: `High quality ${name.toLowerCase()} available at Mega Multi Shop. Best price guaranteed with fast delivery across Bangladesh. Order now and get amazing deals!`,
    images: [
      `https://placehold.co/600x600/${Math.floor(colorIndex).toString(16).padStart(2, '0')}${Math.floor((colorIndex + 60) % 360).toString(16).padStart(2, '0')}80/ffffff?text=${encodeURIComponent(name.split(' ').slice(0, 2).join('+'))}`,
    ],
    rating: Math.round((3 + Math.random() * 2) * 10) / 10,
    reviewCount: randomBetween(5, 500),
    sizes: [],
    createdAt: new Date(2024, randomBetween(0, 11), randomBetween(1, 28)).toISOString(),
  };
}

// Generate products
const allProducts: Product[] = [];
const categoryKeys = Object.keys(productNames);

categoryKeys.forEach((category) => {
  const names = productNames[category];
  names.forEach((name, idx) => {
    allProducts.push(generateProduct(name, category, idx));
  });
  // Generate additional products per category to reach ~160 per category
  for (let i = names.length; i < 125; i++) {
    const baseName = names[i % names.length];
    const variant = `${baseName} V${Math.floor(i / names.length) + 1}`;
    allProducts.push(generateProduct(variant, category, i));
  }
});

export const products = allProducts;

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getProductsByCategory(category: string): Product[] {
  return products.filter((p) => p.category === category);
}

export function getFeaturedProducts(): Product[] {
  return products.filter((p) => p.discountPrice).slice(0, 12);
}

export function searchProducts(query: string): Product[] {
  const q = query.toLowerCase();
  return products.filter(
    (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
  );
}
