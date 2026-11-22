import { FormEvent, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { ACCENT_PALETTES } from '../../data/defaultStore';
import { AccentPalette, AccentThemeId, Product, StoreConfig } from '../../types/store';
import { formatINR } from '../../utils/commerce';

interface StoreEditorTabProps {
  store: StoreConfig;
  products: Product[];
  palette: AccentPalette;
  onUpdateStore: (patch: Partial<StoreConfig>) => void;
  onAddProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onResetDefaults: () => void;
}

export function StoreEditorTab({
  store,
  products,
  palette,
  onUpdateStore,
  onAddProduct,
  onDeleteProduct,
  onResetDefaults,
}: StoreEditorTabProps) {
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Brassware');
  const [newPrice, setNewPrice] = useState('1490');
  const [newOrigin, setNewOrigin] = useState('Jaipur, Rajasthan');
  const [newSummary, setNewSummary] = useState('');
  const [formError, setFormError] = useState('');

  const handleAddProduct = (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(newPrice);
    if (!newName.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError('Enter a product name and a valid ₹ price greater than 0.');
      return;
    }
    setFormError('');
    const id = String(Date.now());
    const fallbackImage = products[0]?.image || '';
    onAddProduct({
      id,
      name: newName.trim(),
      category: newCategory.trim() || 'Craft',
      price: Math.round(numericPrice),
      origin: newOrigin.trim() || store.city,
      shortDescription:
        newSummary.trim() ||
        'Small-batch Indian craft piece made directly with family artisans.',
      description:
        newSummary.trim() ||
        'Small-batch Indian craft piece made directly with family artisans. Carefully packed for safe Pan-India delivery.',
      dimensions: 'Standard studio edition',
      material: 'Natural artisan materials',
      care: 'Wipe gently with a soft dry cloth.',
      variants: ['Standard Edition'],
      inStock: true,
      featured: true,
      rating: 4.9,
      reviewCount: 1,
      image: fallbackImage,
      imageAlt: `${newName.trim()} crafted in ${newOrigin.trim() || store.city}`,
      reviews: [
        {
          id: `rev-${id}`,
          author: 'Studio Preview',
          city: store.city,
          rating: 5,
          date: 'Today',
          comment: 'Newly added product in your live storefront catalogue.',
        },
      ],
    });
    setNewName('');
    setNewSummary('');
  };

  return (
    <div className="space-y-8">
      {/* Brand & Payment Settings */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-zinc-950">
              Live Brand &amp; Store Settings
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Every edit updates the live storefront, cart checkout, and static HTML export
              immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:border-zinc-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Demo Defaults</span>
          </button>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-store-name" className="block text-xs font-semibold text-zinc-800">
              Store Name
            </label>
            <input
              id="edit-store-name"
              type="text"
              value={store.name}
              onChange={(e) => onUpdateStore({ name: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-domain" className="block text-xs font-semibold text-zinc-800">
              Custom Domain (for GoDaddy DNS guide)
            </label>
            <input
              id="edit-domain"
              type="text"
              value={store.domain}
              onChange={(e) => onUpdateStore({ domain: e.target.value })}
              placeholder="yourstore.in"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3.5 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-upi" className="block text-xs font-semibold text-zinc-800">
              UPI ID
            </label>
            <input
              id="edit-upi"
              type="text"
              value={store.upiId}
              onChange={(e) => onUpdateStore({ upiId: e.target.value })}
              placeholder="yourbrand@okaxis"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3.5 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-whatsapp" className="block text-xs font-semibold text-zinc-800">
              WhatsApp Number (91 + 10 digits)
            </label>
            <input
              id="edit-whatsapp"
              type="text"
              value={store.whatsappNumber}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                onUpdateStore({
                  whatsappNumber: digits,
                  phoneDisplay:
                    digits.length >= 12
                      ? `+${digits.slice(0, 2)} ${digits.slice(2, 7)} ${digits.slice(7, 12)}`
                      : e.target.value,
                });
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3.5 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-hero-title" className="block text-xs font-semibold text-zinc-800">
              Hero Headline
            </label>
            <input
              id="edit-hero-title"
              type="text"
              value={store.heroTitle}
              onChange={(e) => onUpdateStore({ heroTitle: e.target.value })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-semibold text-zinc-800">Accent Colour Theme</p>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(ACCENT_PALETTES) as AccentThemeId[]).map((themeKey) => {
                const option = ACCENT_PALETTES[themeKey];
                const active = store.accentTheme === themeKey;
                return (
                  <button
                    key={themeKey}
                    type="button"
                    onClick={() => onUpdateStore({ accentTheme: themeKey })}
                    aria-pressed={active}
                    className={`flex min-h-[44px] items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      active
                        ? 'border-zinc-950 bg-zinc-50 text-zinc-950'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full"
                      style={{ backgroundColor: option.hexPrimary }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Catalogue Manager (js/products.js equivalent) */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <h2 className="font-serif text-2xl font-semibold text-zinc-950">
          Product Catalogue ({products.length} items)
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Add or remove products here — both your live storefront and exported{' '}
          <code className="font-mono text-xs">js/products.js</code> update together.
        </p>

        <form onSubmit={handleAddProduct} className="mt-5 grid gap-4 rounded-xl bg-zinc-50 p-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="new-prod-name" className="block text-xs font-semibold text-zinc-800">
              Product Name *
            </label>
            <input
              id="new-prod-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Jodhpur Hammered Copper Jug"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-prod-cat" className="block text-xs font-semibold text-zinc-800">
              Category
            </label>
            <input
              id="new-prod-cat"
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-prod-price" className="block text-xs font-semibold text-zinc-800">
              Price (₹) *
            </label>
            <input
              id="new-prod-price"
              type="number"
              min={1}
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="new-prod-summary" className="block text-xs font-semibold text-zinc-800">
              Short Description
            </label>
            <input
              id="new-prod-summary"
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="One-line highlight shown on product cards"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-prod-origin" className="block text-xs font-semibold text-zinc-800">
              Craft Origin
            </label>
            <input
              id="new-prod-origin"
              type="text"
              value={newOrigin}
              onChange={(e) => setNewOrigin(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${palette.primary}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Product</span>
            </button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-red-700 sm:col-span-4">
              {formError}
            </p>
          )}
        </form>

        <div className="mt-5 divide-y divide-zinc-200 rounded-xl border border-zinc-200">
          {products.map((product) => (
            <div
              key={product.id}
              className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-zinc-900">{product.name}</p>
                <p className="text-xs text-zinc-500">
                  {product.category} · {product.origin}
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {formatINR(product.price)}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteProduct(product.id)}
                  disabled={products.length <= 1}
                  aria-label={`Delete ${product.name} from catalogue`}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
