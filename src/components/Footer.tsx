import { PageId, StoreConfig } from '../types/store';
import { formatINR } from '../utils/commerce';

interface FooterProps {
  store: StoreConfig;
  onNavigate: (page: PageId) => void;
}

export function Footer({ store, onNavigate }: FooterProps) {
  return (
    <footer className="mt-20 border-t border-zinc-200 bg-white">
      <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <p className="font-serif text-xl font-semibold text-zinc-900">
              {store.name}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-600">
              {store.tagline}
            </p>
            <p className="mt-4 text-xs text-zinc-500">
              {store.city} · Free shipping above {formatINR(store.freeShippingThreshold)}
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold text-zinc-900">Explore</p>
            <ul className="mt-3 space-y-2.5 text-sm text-zinc-600">
              {(
                [
                  ['shop', 'Shop Collection'],
                  ['about', 'Our Story & FAQ'],
                  ['contact', 'Contact & Gifting'],
                  ['cart', 'Cart & Checkout'],
                  ['launch-kit', 'Store Customizer & Export'],
                ] as [PageId, string][]
              ).map(([page, label]) => (
                <li key={page}>
                  <a
                    href={`#${page}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(page);
                    }}
                    className="transition-colors hover:text-zinc-950"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-zinc-900">Direct Support</p>
            <div className="mt-3 space-y-2 text-sm text-zinc-600">
              <p>WhatsApp &amp; Phone: {store.phoneDisplay}</p>
              <p>Email: {store.email}</p>
              <p className="font-mono text-xs text-zinc-500">UPI: {store.upiId}</p>
              <p className="pt-2 text-xs text-zinc-500">
                UPI · Cash on Delivery · WhatsApp Checkout · Pan-India Dispatch
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-zinc-200 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <p>
            &copy; {new Date().getFullYear()} {store.name}. Handcrafted in India.
          </p>
          <p>Domain: {store.domain}</p>
        </div>
      </div>
    </footer>
  );
}
