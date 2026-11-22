import { useState } from 'react';
import { Check, Package, Plus } from 'lucide-react';
import { AccentPalette, Product } from '../types/store';
import { formatINR } from '../utils/commerce';

interface ProductCardProps {
  product: Product;
  palette: AccentPalette;
  onSelect: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  palette,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const handleAdd = () => {
    onQuickAdd(product);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onSelect(product.id)}
        aria-label={`View details for ${product.name}`}
        className="relative block w-full overflow-hidden bg-zinc-100 aspect-[4/3] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
      >
        {!imgError && product.image ? (
          <img
            src={product.image}
            alt={product.imageAlt || product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-zinc-100 px-6 text-center text-zinc-500">
            <Package className="h-8 w-8 text-zinc-400" aria-hidden="true" />
            <span className="font-serif text-sm font-medium text-zinc-700">
              {product.name}
            </span>
          </div>
        )}
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <span>{product.category}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{product.origin}</span>
        </div>

        <h3 className="mt-1.5 font-serif text-lg font-semibold leading-snug text-zinc-900">
          <button
            type="button"
            onClick={() => onSelect(product.id)}
            className="text-left transition-colors hover:text-zinc-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            {product.name}
          </button>
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-zinc-600">
          {product.shortDescription}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold text-zinc-950 tabular-nums">
              {formatINR(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-zinc-400 line-through tabular-nums">
                {formatINR(product.compareAtPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleAdd}
            disabled={!product.inStock}
            aria-label={`Add ${product.name} to cart`}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 ${
              justAdded
                ? 'bg-emerald-700 text-white'
                : `${palette.primary}`
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Added</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
