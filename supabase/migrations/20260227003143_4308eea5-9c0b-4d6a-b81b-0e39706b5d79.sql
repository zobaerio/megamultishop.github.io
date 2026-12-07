
-- Seed demo products for the store
INSERT INTO public.products (name, slug, price, discount_price, stock, category, description, images) VALUES
('Samsung Galaxy A54 5G', 'samsung-galaxy-a54-5g', 42999, 38999, 25, 'Electronics', 'Samsung Galaxy A54 5G with 8GB RAM, 256GB storage, 6.4" Super AMOLED display', ARRAY['https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=400']),
('iPhone 15 Pro Max', 'iphone-15-pro-max', 189999, 179999, 10, 'Electronics', 'Apple iPhone 15 Pro Max 256GB, A17 Pro chip, Titanium design', ARRAY['https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400']),
('Sony WH-1000XM5 Headphones', 'sony-wh-1000xm5', 32000, 28500, 15, 'Electronics', 'Industry-leading noise canceling wireless headphones', ARRAY['https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=400']),
('Men''s Casual Polo Shirt', 'mens-casual-polo-shirt', 1200, 899, 100, 'Fashion', 'Premium cotton polo shirt, available in multiple colors', ARRAY['https://images.unsplash.com/photo-1625910513413-5fc421e0bb6b?w=400']),
('Women''s Kurti Collection', 'womens-kurti-collection', 1500, 1199, 80, 'Fashion', 'Elegant embroidered kurti, perfect for casual and festive wear', ARRAY['https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=400']),
('Nike Air Max 270', 'nike-air-max-270', 14999, 12499, 30, 'Fashion', 'Nike Air Max 270 running shoes with Max Air unit', ARRAY['https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400']),
('Wooden Bookshelf 5-Tier', 'wooden-bookshelf-5-tier', 5500, 4800, 20, 'Home & Living', '5-tier wooden bookshelf, perfect for living room or study', ARRAY['https://images.unsplash.com/photo-1594620302200-9a762244a156?w=400']),
('LED Desk Lamp', 'led-desk-lamp', 1800, 1499, 50, 'Home & Living', 'Adjustable LED desk lamp with USB charging port', ARRAY['https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=400']),
('Vitamin C Face Serum', 'vitamin-c-face-serum', 850, 699, 200, 'Beauty', '30ml Vitamin C serum for glowing, healthy skin', ARRAY['https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=400']),
('Hair Dryer Professional', 'hair-dryer-professional', 3200, 2699, 40, 'Beauty', '2000W professional hair dryer with ionic technology', ARRAY['https://images.unsplash.com/photo-1522338242992-e1a54571a3f8?w=400']),
('Cricket Bat - English Willow', 'cricket-bat-english-willow', 8500, 7200, 15, 'Sports', 'Premium English Willow cricket bat, full size', ARRAY['https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=400']),
('Yoga Mat Premium', 'yoga-mat-premium', 1500, 1199, 60, 'Sports', '6mm thick anti-slip yoga mat with carrying strap', ARRAY['https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=400']),
('Python Programming Book', 'python-programming-book', 600, 499, 100, 'Books', 'Learn Python programming from scratch - Bangla edition', ARRAY['https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400']),
('Children''s Story Book Set', 'childrens-story-book-set', 450, 350, 150, 'Books', 'Set of 5 illustrated story books for children ages 5-10', ARRAY['https://images.unsplash.com/photo-1512820790803-83ca734da794?w=400']),
('Basmati Rice 5kg', 'basmati-rice-5kg', 850, NULL, 500, 'Groceries', 'Premium long grain Basmati rice, 5kg pack', ARRAY['https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400']),
('Organic Honey 500g', 'organic-honey-500g', 650, 550, 200, 'Groceries', 'Pure organic Sundarbans honey, 500g jar', ARRAY['https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400']),
('LEGO City Police Set', 'lego-city-police-set', 4500, 3899, 25, 'Toys & Games', 'LEGO City Police Station building set, 743 pieces', ARRAY['https://images.unsplash.com/photo-1587654780291-39c9404d7dd0?w=400']),
('Remote Control Car', 'remote-control-car', 2200, 1899, 35, 'Toys & Games', 'High-speed RC car with rechargeable battery', ARRAY['https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?w=400']),
('Laptop Backpack', 'laptop-backpack', 2500, 1999, 75, 'Fashion', 'Water-resistant laptop backpack with USB charging port, fits 15.6"', ARRAY['https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400']),
('Smart Watch Band', 'smart-watch-band', 5999, 4999, 40, 'Electronics', 'Fitness tracker with heart rate monitor, SpO2, sleep tracking', ARRAY['https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400'])
ON CONFLICT (slug) DO NOTHING;
