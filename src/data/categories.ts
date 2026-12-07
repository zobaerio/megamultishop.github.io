import { Category } from "@/types";

export const categories: Category[] = [
  { 
    id: "1", 
    name: "Electronics", 
    slug: "electronics", 
    icon: "📱", 
    productCount: 150,
    subcategories: [
      { id: "1-1", name: "Mobile Phones", slug: "mobile-phones", productCount: 50 },
      { id: "1-2", name: "Laptops", slug: "laptops", productCount: 30 },
      { id: "1-3", name: "Tablets", slug: "tablets", productCount: 25 },
      { id: "1-4", name: "Accessories", slug: "accessories", productCount: 45 },
    ]
  },
  { 
    id: "2", 
    name: "Fashion", 
    slug: "fashion", 
    icon: "👗", 
    productCount: 200,
    subcategories: [
      { id: "2-1", name: "Men's Clothing", slug: "mens-clothing", productCount: 80 },
      { id: "2-2", name: "Women's Clothing", slug: "womens-clothing", productCount: 90 },
      { id: "2-3", name: "Shoes", slug: "shoes", productCount: 30 },
    ]
  },
  { 
    id: "3", 
    name: "Home & Living", 
    slug: "home-living", 
    icon: "🏠", 
    productCount: 120,
    subcategories: [
      { id: "3-1", name: "Furniture", slug: "furniture", productCount: 40 },
      { id: "3-2", name: "Kitchen", slug: "kitchen", productCount: 35 },
      { id: "3-3", name: "Decoration", slug: "decoration", productCount: 25 },
      { id: "3-4", name: "Appliances", slug: "appliances", productCount: 20 },
    ]
  },
  { 
    id: "4", 
    name: "Beauty", 
    slug: "beauty", 
    icon: "💄", 
    productCount: 100,
    subcategories: [
      { id: "4-1", name: "Skincare", slug: "skincare", productCount: 40 },
      { id: "4-2", name: "Makeup", slug: "makeup", productCount: 35 },
      { id: "4-3", name: "Hair Care", slug: "hair-care", productCount: 25 },
    ]
  },
  { 
    id: "5", 
    name: "Sports", 
    slug: "sports", 
    icon: "⚽", 
    productCount: 80,
    subcategories: [
      { id: "5-1", name: "Fitness", slug: "fitness", productCount: 30 },
      { id: "5-2", name: "Outdoor", slug: "outdoor", productCount: 25 },
      { id: "5-3", name: "Team Sports", slug: "team-sports", productCount: 25 },
    ]
  },
  { 
    id: "6", 
    name: "Books", 
    slug: "books", 
    icon: "📚", 
    productCount: 90,
    subcategories: [
      { id: "6-1", name: "Fiction", slug: "fiction", productCount: 35 },
      { id: "6-2", name: "Educational", slug: "educational", productCount: 30 },
      { id: "6-3", name: "Islamic", slug: "islamic", productCount: 25 },
    ]
  },
  { 
    id: "7", 
    name: "Groceries", 
    slug: "groceries", 
    icon: "🛒", 
    productCount: 160,
    subcategories: [
      { id: "7-1", name: "Fresh Food", slug: "fresh-food", productCount: 60 },
      { id: "7-2", name: "Packaged Food", slug: "packaged-food", productCount: 50 },
      { id: "7-3", name: "Beverages", slug: "beverages", productCount: 30 },
      { id: "7-4", name: "Household", slug: "household", productCount: 20 },
    ]
  },
  { 
    id: "8", 
    name: "Toys & Games", 
    slug: "toys-games", 
    icon: "🎮", 
    productCount: 70,
    subcategories: [
      { id: "8-1", name: "Kids Toys", slug: "kids-toys", productCount: 30 },
      { id: "8-2", name: "Video Games", slug: "video-games", productCount: 25 },
      { id: "8-3", name: "Board Games", slug: "board-games", productCount: 15 },
    ]
  },
];
