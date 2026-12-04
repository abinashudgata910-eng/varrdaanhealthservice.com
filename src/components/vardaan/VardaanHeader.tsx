import { useState } from 'react';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { AppView, VardaanUser } from '../../types/vardaan';
import { ROLE_LABELS } from '../../utils/vardaan';
import { PWAInstallButton } from './PWAInstallButton';
import { VardaanLogo } from './VardaanLogo';

interface VardaanHeaderProps {
  activeView: AppView;
  currentUser: VardaanUser | null;
  portalAlertCount?: number;
  onNavigate: (view: AppView) => void;
}

const NAV_LINKS: { id: AppView; label: string }[] = [
  { id: 'home', label: 'Services' },
  { id: 'book', label: 'Book 1-Hr Care' },
  { id: 'portal', label: 'Role Portal' },
  { id: 'contact', label: 'Contact' },
];

export function VardaanHeader({
  activeView,
  currentUser,
  portalAlertCount = 0,
  onNavigate,
}: VardaanHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNav = (view: AppView) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  const mobilePortalLabel = !currentUser
    ? 'Sign In'
    : currentUser.role === 'admin'
      ? 'Admin'
      : currentUser.role === 'customer'
        ? 'My Care'
        : 'Jobs';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Single-line Brand Logo Lockup */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('home');
          }}
          aria-label="Vardaan Health Home"
          className="inline-flex min-w-0 items-center rounded-md whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E]"
        >
          <VardaanLogo variant="header" />
        </a>

        {/* Zone 2: 4 Concise Single-Line Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-7"
          aria-label="Primary Navigation"
        >
          {NAV_LINKS.map((item) => {
            const active = activeView === item.id;
            const showCount = item.id === 'portal' && portalAlertCount > 0;
            return (
              <a
                key={item.id}
                href={item.id === 'home' ? '/' : `/${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E] ${
                  active
                    ? 'text-[#0F766E] after:absolute after:inset-x-0 after:-bottom-[21px] after:h-[2px] after:bg-[#0F766E]'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span>{item.label}</span>
                {showCount && (
                  <span className="inline-flex min-w-[20px] items-center justify-center rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900 tabular-nums">
                    {portalAlertCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Install App (when available) + Primary Action CTA + Mobile Hamburger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() => handleNav('portal')}
            className="inline-flex min-h-[40px] sm:min-h-[44px] items-center gap-1.5 sm:gap-2 rounded-lg bg-[#0F766E] px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#115E59] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{mobilePortalLabel}</span>
            <span className="hidden sm:inline">
              {currentUser
                ? `${ROLE_LABELS[currentUser.role]} Portal`
                : 'Sign In'}
            </span>
            {currentUser && portalAlertCount > 0 && (
              <span className="inline-flex min-w-[18px] sm:min-w-[20px] items-center justify-center rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                {portalAlertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-800 md:hidden cursor-pointer hover:bg-slate-50"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const showCount = item.id === 'portal' && portalAlertCount > 0;
              return (
                <a
                  key={item.id}
                  href={item.id === 'home' ? '/' : `/${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.id);
                  }}
                  aria-current={activeView === item.id ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 text-base font-medium ${
                    activeView === item.id
                      ? 'bg-teal-50 text-[#0F766E]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                  }`}
                >
                  <span>{item.label}</span>
                  {showCount && (
                    <span className="inline-flex min-w-[22px] items-center justify-center rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-bold text-amber-900 tabular-nums">
                      {portalAlertCount}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
