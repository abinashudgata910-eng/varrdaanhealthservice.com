import { MessageCircle } from 'lucide-react';
import { AppView } from '../../types/vardaan';
import { buildVardaanWhatsAppUrl, VARDAAN_BRAND } from '../../utils/vardaan';
import { PWAInstallButton } from './PWAInstallButton';
import { VardaanLogo } from './VardaanLogo';

interface VardaanFooterProps {
  onNavigate: (view: AppView) => void;
  onOpenPrivacy: () => void;
}

export function VardaanFooter({
  onNavigate,
  onOpenPrivacy,
}: VardaanFooterProps) {
  const waHref = buildVardaanWhatsAppUrl(
    'Namaste Vardaan Health, I need 1-hour home healthcare support.'
  );

  return (
    <>
      <footer className="mt-16 border-t border-slate-200 bg-white pb-20 md:pb-0">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('home');
                }}
                aria-label="Vardaan Health Home"
                className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E]"
              >
                <VardaanLogo variant="full" />
              </a>
              <p className="mt-2 max-w-sm text-sm text-slate-600">
                Medicine home delivery, home treatment, Home ICU, and lab sample
                collection fulfilled within 1 hour of request generation.
              </p>
              <p className="mt-3 font-mono text-xs text-[#0F766E]">
                {VARDAAN_BRAND.website}
              </p>
              <PWAInstallButton variant="footer" />
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-950">Quick Access</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                {(
                  [
                    ['home', '1-Hour Services'],
                    ['book', 'Book Urgent Care'],
                    ['portal', 'Sign In & Partner Portals'],
                    ['contact', '24×7 Helpline & Contact'],
                  ] as [AppView, string][]
                ).map(([view, label]) => (
                  <li key={view}>
                    <a
                      href={view === 'home' ? '/' : `/${view}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(view);
                      }}
                      className="hover:text-[#0F766E]"
                    >
                      {label}
                    </a>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="text-left hover:text-[#0F766E] cursor-pointer"
                  >
                    Privacy Policy &amp; Account Deletion
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-950">Official Contact</p>
              <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                <p className="font-mono text-slate-900">
                  WhatsApp &amp; Call: {VARDAAN_BRAND.phoneDisplay}
                </p>
                <p>Email: {VARDAAN_BRAND.email}</p>
                <p>Website: {VARDAAN_BRAND.website}</p>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col justify-between gap-2 border-t border-slate-200 pt-5 pb-16 text-xs text-slate-500 sm:flex-row sm:pb-0 sm:pr-40">
            <p>&copy; {new Date().getFullYear()} {VARDAAN_BRAND.name}. All rights reserved.</p>
            <p>Admin-Verified Doctors, Health Partners &amp; Delivery Partners</p>
          </div>
        </div>
      </footer>

      {/* Compact Sticky WhatsApp Emergency Button positioned above MobileBottomNav on mobile */}
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`WhatsApp Vardaan Health at ${VARDAAN_BRAND.phoneRaw}`}
        className="fixed right-3 bottom-20 z-40 inline-flex h-11 items-center gap-2 rounded-full bg-[#15803D] px-3.5 text-xs font-semibold text-white shadow-md transition-transform hover:-translate-y-0.5 hover:bg-[#166534] md:right-6 md:bottom-6 md:h-12 md:px-4 md:text-sm"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        <span>WhatsApp</span>
      </a>
    </>
  );
}
