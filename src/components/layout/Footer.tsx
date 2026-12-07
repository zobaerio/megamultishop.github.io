import { Link } from "react-router-dom";
import AppDownloadButton from "@/components/layout/AppDownloadButton";

export default function Footer() {
  return (
    <footer className="bg-gradient-dark text-muted-foreground mt-12">
      <div className="container py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <h3 className="text-lg font-display font-bold text-primary-foreground mb-3">
              Mega Multi Shop
            </h3>
            <p className="text-sm leading-relaxed">
              Bangladesh's premier multi-vendor marketplace. Quality products, best prices, fast delivery.
            </p>
            <div className="mt-4">
              <AppDownloadButton className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-primary text-primary-foreground text-sm font-bold rounded-lg hover:opacity-90 transition-opacity" />
            </div>
          </div>
          <div>
            <h4 className="font-semibold text-primary-foreground mb-3">Quick Links</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/products" className="hover:text-primary transition-colors">All Products</Link></li>
              <li><Link to="/cart" className="hover:text-primary transition-colors">Cart</Link></li>
              <li><Link to="/track-order" className="hover:text-primary transition-colors">Track Order</Link></li>
              <li><Link to="/about" className="hover:text-primary transition-colors">About Us</Link></li>
              <li><Link to="/contact" className="hover:text-primary transition-colors">Contact Us</Link></li>
              <li><Link to="/become-reseller" className="hover:text-primary transition-colors">Become a Reseller 💰</Link></li>
              <li><Link to="/admin" className="hover:text-primary transition-colors text-xs opacity-60">Admin Panel</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-primary-foreground mb-3">Customer Service</h4>
            <ul className="space-y-2 text-sm">
              <li>📞 +880 1317 832 848</li>
              <li>📞 018 3231 3998</li>
              <li>📧 support@megamultishop.com</li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-primary-foreground mb-3">Payment Methods</h4>
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="px-3 py-1 rounded-full bg-muted/10 border border-muted/20">bKash</span>
              <span className="px-3 py-1 rounded-full bg-muted/10 border border-muted/20">Nagad</span>
              <span className="px-3 py-1 rounded-full bg-muted/10 border border-muted/20">COD</span>
            </div>
          </div>
        </div>
        <div className="border-t border-muted/20 mt-8 pt-6 text-center text-xs">
          <Link to="/admin" className="hover:text-primary transition-colors cursor-pointer">©</Link> 2026 Mega Multi Shop. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
