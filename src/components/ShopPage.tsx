import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { AccentPalette, Product } from '../types/store';
import { ProductCard } from './ProductCard';

interface ShopPageProps {
  products: Product[];
  palette: AccentPalette;
  onSelectProduct: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
}

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';

export function ShopPage({
  products,
  palette,
  onSelectProduct,
  onQuickAdd,
}: ShopPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesQuery =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query) ||
        product.origin.toLowerCase().includes(query) ||
        product.shortDescription.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [products, selectedCategory, searchQuery, sortBy]);

  const resetFilters = () => {
    setSelectedCategory('All');
    setSearchQuery('');
    setSortBy('featured');
  };

  return (
    <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200 pb-8">
        <p className="text-xs font-medium text-zinc-500">
          Complete Catalogue · All prices inclusive of GST
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950 sm:text-4xl">
          Shop All Objects
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-600">
          Filter by craft category, search by material or origin, and tap any item to
          inspect dimensions, care notes, and buyer reviews.
        </p>
      </div>

      {/* Controls Bar */}
      <div className="mt-7 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Interactive Category Segmented Buttons */}
        <div
          role="group"
          aria-label="Filter by product category"
          className="flex flex-wrap items-center gap-1.5 rounded-lg bg-zinc-100 p-1"
        >
          {categories.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Search & Sort */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-64">
            <label htmlFor="shop-search" className="sr-only">
              Search products
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="shop-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search brass, indigo, vase..."
              className="min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white py-2 pr-9 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="shop-sort" className="text-xs font-medium text-zinc-500 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="shop-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[44px] rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <p className="mt-6 text-xs text-zinc-500 tabular-nums">
        Showing {filteredProducts.length} of {products.length} products
        {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
      </p>

      {/* Product Grid or Empty State */}
      {filteredProducts.length > 0 ? (
        <div className="mt-5 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              palette={palette}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center">
          <p className="font-serif text-xl font-semibold text-zinc-900">
            No matching pieces found
          </p>
          <p className="mt-2 text-sm text-zinc-600">
            Try clearing your search term or switching back to all categories.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className={`mt-5 inline-flex min-h-[44px] items-center rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer ${palette.primary}`}
          >
            Reset Filters
          </button>
        </div>
      )}
    </section>
  );
}
