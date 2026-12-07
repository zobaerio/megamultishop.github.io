import { Link } from "react-router-dom";
import heroBanner from "@/assets/hero-banner.jpg";

export default function HeroBanner() {
  return (
    <section className="relative overflow-hidden">
      <div className="relative h-[300px] sm:h-[400px] lg:h-[480px]">
        <img
          src={heroBanner}
          alt="Mega Multi Shop - Your favorite marketplace"
          className="w-full h-full object-cover"
          loading="eager"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-foreground/70 via-foreground/30 to-transparent" />
        <div className="absolute inset-0 flex items-center">
          <div className="container">
            <div className="max-w-lg animate-fade-in-up">
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-display font-extrabold text-primary-foreground leading-tight mb-3">
                Mega Deals<br />
                <span className="text-accent">Up to 60% Off</span>
              </h2>
              <p className="text-primary-foreground/80 text-sm sm:text-base mb-5">
                Shop thousands of products from trusted sellers across Bangladesh. Fast delivery guaranteed.
              </p>
              <Link
                to="/products"
                className="inline-block px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity shadow-hover"
              >
                Shop Now →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
