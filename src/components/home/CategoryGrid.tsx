import { Link } from "react-router-dom";
import { categories } from "@/data/categories";

export default function CategoryGrid() {
  return (
    <section className="container py-8">
      <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-5">
        Shop by Category
      </h2>
      <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {categories.map((cat) => (
          <Link
            key={cat.id}
            to={`/products?category=${cat.slug}`}
            className="flex flex-col items-center gap-2 p-3 rounded-xl bg-card border border-border hover:border-primary hover:shadow-hover transition-all duration-300 group"
          >
            <span className="text-3xl sm:text-4xl group-hover:scale-110 transition-transform group-hover:animate-bounce-subtle">
              {cat.icon}
            </span>
            <span className="text-xs sm:text-sm font-medium text-foreground text-center leading-tight">
              {cat.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
