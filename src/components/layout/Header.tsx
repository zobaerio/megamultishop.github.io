import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingCart, Search, Menu, X, ChevronDown, Heart, Camera } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { categories } from "@/data/categories";
import ImageSearchDialog from "@/components/search/ImageSearchDialog";
import AppDownloadButton from "@/components/layout/AppDownloadButton";

export default function Header() {
  const { totalItems } = useCart();
  const { user, isAdmin, isReseller, signOut } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [catDropdown, setCatDropdown] = useState(false);
  const [imgDialogOpen, setImgDialogOpen] = useState(false);
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    const q = raw.toLowerCase();
    if (q === "admin" && isAdmin) {
      navigate("/admin");
      setSearchQuery("");
      return;
    }
    // Detect tracking ID (e.g. MMS-XXXXXXXX) and redirect to track order page
    if (/^mms-[a-z0-9]{4,}$/i.test(raw)) {
      navigate(`/track-order?tid=${encodeURIComponent(raw.toUpperCase())}`);
      setSearchQuery("");
      return;
    }
    if (q) {
      navigate(`/products?search=${encodeURIComponent(raw)}`);
      setSearchQuery("");
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40">


      {/* Main header */}
      <div className="bg-card shadow-card">
        <div className="container flex items-center gap-4 py-3">
          <button className="lg:hidden p-1" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          <Link to="/" className="flex-shrink-0">
            <h1 className="text-xl sm:text-2xl font-display font-extrabold text-gradient-primary">
              Mega Multi Shop
            </h1>
          </Link>

          <form onSubmit={handleSearch} className="flex-1 max-w-2xl hidden md:flex">
            <div className="relative w-full flex">
              <input
                type="text"
                placeholder="Search products... (type 'Admin' for admin panel)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2.5 border-2 border-r-0 border-primary/30 bg-background text-foreground focus:outline-none focus:border-primary transition-colors rounded-l-lg"
              />
              <button type="button" onClick={() => setImgDialogOpen(true)} className="px-3 flex items-center bg-background border-2 border-r-0 border-primary/30 hover:bg-muted" title="ছবি দিয়ে সার্চ">
                <Camera className="w-5 h-5 text-primary" />
              </button>
              <button type="submit" className="px-5 bg-gradient-primary text-primary-foreground rounded-r-lg hover:opacity-90 transition-opacity">
                <Search className="w-5 h-5" />
              </button>
            </div>
          </form>

          <AppDownloadButton className="hidden md:flex items-center gap-1.5 px-3 py-2 bg-gradient-primary text-primary-foreground text-sm font-bold rounded-lg hover:opacity-90 transition-opacity" />
          {user && (
            <>
              <Link to="/dashboard" className="hidden md:flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary" title="Dashboard">
                Dashboard
              </Link>
              <Link to="/wishlist" className="relative flex items-center gap-1 ml-auto md:ml-0" title="Wishlist">
                <Heart className="w-5 h-5 text-foreground" />
              </Link>
            </>
          )}


          <Link to="/cart" className="relative flex items-center gap-1 ml-auto md:ml-0">
            <ShoppingCart className="w-6 h-6 text-foreground" />
            {totalItems > 0 && (
              <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-secondary text-secondary-foreground text-xs flex items-center justify-center font-bold animate-pulse-glow">
                {totalItems}
              </span>
            )}
          </Link>
        </div>

        <form onSubmit={handleSearch} className="md:hidden px-4 pb-3">
          <div className="relative flex">
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3 py-2 border-2 border-r-0 border-primary/30 bg-background text-foreground focus:outline-none focus:border-primary text-sm rounded-l-lg"
            />
            <button type="button" onClick={() => setImgDialogOpen(true)} className="px-3 flex items-center bg-background border-2 border-r-0 border-primary/30" title="ছবি দিয়ে সার্চ">
              <Camera className="w-4 h-4 text-primary" />
            </button>
            <button type="submit" className="px-4 bg-gradient-primary text-primary-foreground rounded-r-lg">
              <Search className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Category nav */}
      <nav className="bg-card border-b border-border hidden lg:block">
        <div className="container">
          <div className="flex items-center gap-1">
            <Link to="/" className="px-4 py-2.5 text-sm font-medium text-primary hover:underline">
              🏠 Home
            </Link>
            <div className="relative" onMouseEnter={() => setCatDropdown(true)} onMouseLeave={() => setCatDropdown(false)}>
              <button className="flex items-center gap-1 px-4 py-2.5 text-sm font-medium text-foreground hover:text-primary transition-colors">
                All Categories <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {catDropdown && (
                <div className="absolute top-full left-0 w-56 bg-card rounded-lg shadow-elevated border border-border py-2 z-50">
                  {categories.map((cat) => (
                    <Link key={cat.id} to={`/products?category=${cat.slug}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted transition-colors">
                      <span>{cat.icon}</span>
                      <span>{cat.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {categories.slice(0, 6).map((cat) => (
              <Link key={cat.id} to={`/products?category=${cat.slug}`} className="px-3 py-2.5 text-sm text-muted-foreground hover:text-primary transition-colors whitespace-nowrap">
                {cat.name}
              </Link>
            ))}
            <Link to="/products" className="px-3 py-2.5 text-sm font-medium text-primary hover:underline">
              View All
            </Link>
            <Link to="/about" className="px-3 py-2.5 text-sm text-muted-foreground hover:text-primary transition-colors whitespace-nowrap">
              About Us
            </Link>
            <Link to="/contact" className="px-3 py-2.5 text-sm text-muted-foreground hover:text-primary transition-colors whitespace-nowrap">
              Contact Us
            </Link>
          </div>
        </div>
      </nav>

      {mobileMenuOpen && (
        <div className="lg:hidden bg-card border-b border-border animate-slide-in-right">
          <div className="py-2">
            <Link to="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-primary hover:bg-muted transition-colors">
              <span>🏠</span>
              <span>Home</span>
            </Link>
            {categories.map((cat) => (
              <Link key={cat.id} to={`/products?category=${cat.slug}`} onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted transition-colors">
                <span>{cat.icon}</span>
                <span>{cat.name}</span>
              </Link>
            ))}
            <div className="px-4 pt-2">
              <AppDownloadButton className="flex w-full items-center justify-center gap-2 px-4 py-3 bg-gradient-primary text-primary-foreground text-sm font-bold rounded-lg hover:opacity-90 transition-opacity" />
            </div>
          </div>
        </div>
      )}
      <ImageSearchDialog
        open={imgDialogOpen}
        onClose={() => setImgDialogOpen(false)}
        onKeywords={(kw) => setSearchQuery(kw)}
      />
    </header>
  );
}
