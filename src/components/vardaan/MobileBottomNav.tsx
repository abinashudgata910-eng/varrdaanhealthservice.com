import { CalendarPlus, HeartPulse, PhoneCall, ShieldCheck } from 'lucide-react';
import { AppView } from '../../types/vardaan';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const MOBILE_TABS: {
  id: AppView;
  label: string;
  icon: typeof HeartPulse;
}[] = [
  { id: 'home', label: 'Services', icon: HeartPulse },
  { id: 'book', label: 'Book 1-Hr', icon: CalendarPlus },
  { id: 'portal', label: 'Portal', icon: ShieldCheck },
  { id: 'contact', label: 'Helpline', icon: PhoneCall },
];

export function MobileBottomNav({
  activeView,
  onNavigate,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile App Bottom Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe md:hidden"
    >
      <div className="grid h-16 grid-cols-4">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0F766E] ${
                active ? 'text-[#0F766E]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#0F766E]"
                />
              )}
              <Icon
                className={`h-5 w-5 ${active ? 'text-[#0F766E]' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
