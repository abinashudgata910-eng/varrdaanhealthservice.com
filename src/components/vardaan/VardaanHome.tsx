import { ArrowRight, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { AppView, ServiceType, UserRole, VardaanUser } from '../../types/vardaan';
import { SelectedMapLocation } from '../../utils/mapsHelpers';
import { ROLE_LABELS, SERVICE_CATALOG, VARDAAN_BRAND } from '../../utils/vardaan';
import { VardaanLocationMapPicker } from './VardaanLocationMapPicker';

interface VardaanHomeProps {
  currentUser?: VardaanUser | null;
  portalAlertCount?: number;
  onBookService: (serviceType: ServiceType) => void;
  onBookFromMapLocation: (location: SelectedMapLocation) => void;
  onOpenPortal: (preferredRole?: UserRole) => void;
  onNavigate: (view: AppView) => void;
}

const HERO_IMAGE = '/src/assets/images/vardaan_hero_care_1795343726073.jpg';

const PORTAL_CARDS: {
  role: UserRole;
  title: string;
  requirements: string;
  capabilities: string;
}[] = [
  {
    role: 'customer',
    title: 'Customer Login',
    requirements: 'Strong Password authentication',
    capabilities: 'Book medicine delivery, home treatment, Home ICU, or lab tests with a live 60-minute SLA tracker.',
  },
  {
    role: 'doctor',
    title: 'Doctor Portal',
    requirements: 'Strong Password · Medical Reg. No. · Department · Certificate · Admin Approval',
    capabilities: 'Receive instant departmental consultation alerts (Gynecology, Diabetology/Endocrinology, Cardiology & more) and manage accepted patients.',
  },
  {
    role: 'health_partner',
    title: 'Health Partner Portal',
    requirements: 'Strong Password · Nursing/Lab Reg. No. · Certificate Photo · Admin Approval',
    capabilities: 'Attend home treatment visits, Home ICU shifts, and sterile diagnostic sample collection within 1 hour.',
  },
  {
    role: 'delivery_partner',
    title: 'Delivery Partner Portal',
    requirements: 'Strong Password · Driving License No. · License Photo · Admin Approval',
    capabilities: 'Complete rapid 60-minute medicine home deliveries and cold-chain lab sample handoffs.',
  },
  {
    role: 'admin',
    title: 'Admin Command',
    requirements: 'Protected Admin Strong Password',
    capabilities: 'Verify certificates & licenses, approve new registrations, assign 1-hour requests, and terminate access anytime.',
  },
];

export function VardaanHome({
  currentUser,
  portalAlertCount = 0,
  onBookService,
  onBookFromMapLocation,
  onOpenPortal,
}: VardaanHomeProps) {
  return (
    <div>
      {/* Active Signed-In User Quick Return Strip */}
      {currentUser && (
        <section
          aria-label="Active signed-in workspace shortcut"
          className="border-b border-teal-200 bg-teal-50/80"
        >
          <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5 text-sm text-slate-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span>
                Signed in as <strong>{currentUser.fullName}</strong> ({ROLE_LABELS[currentUser.role]})
                {portalAlertCount > 0 && (
                  <>
                    {' '}
                    &middot;{' '}
                    <strong className="font-mono text-amber-800 tabular-nums">
                      {portalAlertCount}{' '}
                      {currentUser.role === 'admin'
                        ? 'pending approval / live request(s)'
                        : 'active 1-hour request(s)'}
                    </strong>
                  </>
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenPortal(currentUser.role)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] whitespace-nowrap cursor-pointer"
            >
              <span>Open {ROLE_LABELS[currentUser.role]} Dashboard</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Section 1: Hero Split */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="text-xs font-semibold text-[#0F766E]">
                60-Minute Rapid Home Healthcare · {VARDAAN_BRAND.website}
              </p>
              <h1 className="mt-3 text-3xl font-bold leading-[1.12] tracking-tight text-slate-950 sm:text-5xl">
                Hospital-Grade Home Care Within One Hour
              </h1>
              <p className="mt-5 max-w-prose text-base leading-relaxed text-slate-600">
                Medicine home delivery, nurse-led home treatment, full Home ICU setup,
                and sterile lab sample collection — dispatched within 60 minutes of
                request generation by Admin-verified doctors and partners.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => onBookService('medicine_delivery')}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#115E59] sm:w-auto cursor-pointer"
                >
                  <span>Request 1-Hour Care</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPortal(currentUser?.role)}
                  className="inline-flex min-h-[46px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 whitespace-nowrap transition-colors hover:border-slate-900 sm:w-auto cursor-pointer"
                >
                  {currentUser
                    ? `Open ${ROLE_LABELS[currentUser.role]} Portal`
                    : 'Sign In / Register'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="h-full min-h-[260px] overflow-hidden rounded-2xl bg-slate-100">
                <img
                  src={HERO_IMAGE}
                  alt="Vardaan Health doctor checking a senior patient's blood pressure at home"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Clinical Promise Strip */}
          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-slate-200 pt-7 md:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Response SLA</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                &le; 60 Minutes Guaranteed
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Clinical Coverage</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">
                Meds · Treatment · ICU · Labs
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Staff Verification</p>
              <p className="mt-1 text-sm font-semibold text-slate-950">
                Reg. No. &amp; License Audited
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">24&times;7 Helpline &amp; WhatsApp</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-950 tabular-nums">
                {VARDAAN_BRAND.phoneDisplay}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: 5 Core 1-Hour Healthcare Services */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#0F766E]">
            All Services Fulfilled Within 1 Hour of Request Generation
          </p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
            Five Essential 1-Hour Home Healthcare Services
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Every booking broadcasts instantly to all verified delivery partners, health
            partners, or departmental doctors and locks exclusively to the first responder
            while Admin tracks the full lifecycle.
          </p>
        </div>

        <div className="mt-9 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_CATALOG.map((service) => (
            <article
              key={service.id}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                <img
                  src={service.image}
                  alt={service.imageAlt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                  <span className="font-semibold text-[#0F766E]">{service.slaLabel}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="tabular-nums">{service.startingFee}</span>
                </div>

                <h3 className="mt-2 text-xl font-bold text-slate-950">
                  {service.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {service.subtitle}
                </p>

                <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  {service.highlights.map((point) => (
                    <li key={point}>&bull; {point}</li>
                  ))}
                </ul>

                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onBookService(service.id)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] cursor-pointer"
                  >
                    <span>Book {service.title}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Section 2.5: Interactive Google Maps Doorstep Pin Finder */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Google Maps Doorstep Pin &amp; Address Finder</span>
            </div>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
              Pin Your Home Location for 1-Hour Care
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Search your street or landmark, use your GPS location, or tap the map to drop an
              exact doorstep pin. Your address and PIN code carry directly into the booking form.
            </p>
          </div>

          <div className="mt-7 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 sm:p-6">
            <VardaanLocationMapPicker
              actionLabel="Book 1-Hour Care at This Pin"
              onActionClick={onBookFromMapLocation}
            />
          </div>
        </div>
      </section>

      {/* Section 3: 5 Role-Based Portals & Admin Governance */}
      <section className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#0F766E]">
                Strong Password Authentication &amp; Strict Admin Governance
              </p>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">
                Dedicated Portals for Patients, Clinicians, Riders &amp; Admin
              </h2>
            </div>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PORTAL_CARDS.map((card) => (
              <article
                key={card.role}
                className="flex flex-col rounded-xl border border-slate-200 bg-[#F8FAFC] p-6"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{card.title}</span>
                </div>
                <p className="mt-2 text-xs font-medium text-slate-500">
                  {card.requirements}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {card.capabilities}
                </p>
                <div className="mt-auto pt-5">
                  <button
                    type="button"
                    onClick={() => onOpenPortal(card.role)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer"
                  >
                    Open {card.title}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
