import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'footer';
}

export function PWAInstallButton({
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Suppress button when already running as an installed PWA or native Capacitor app
  if (isInstalled) {
    return null;
  }

  // In header: stay ultra-clean — show only when native install prompt is ready or on iOS Safari
  if (variant === 'header' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-teal-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isIOS ? 'Install iOS' : 'Install App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0F766E] hover:bg-teal-50 hover:text-[#0F766E] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
        >
          <Smartphone className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <span>
            {isInstallable
              ? 'Install Vardaan Mobile App'
              : isIOS
                ? 'Install on iPhone / iPad'
                : 'Get Mobile App (Android & iOS)'}
          </span>
        </button>
      )}

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Vardaan Health App Icon"
                  className="h-11 w-11 rounded-xl border border-slate-200 object-cover"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-slate-950"
                  >
                    Install Vardaan Health App
                  </h3>
                  <p className="text-xs text-slate-600">
                    1-Hour Home Care · Android &amp; iOS Ready
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-3 rounded-xl border border-teal-100 bg-teal-50/70 p-4 text-sm text-slate-800">
                <p className="font-semibold text-[#0F766E]">
                  Install on iPhone / iPad (Safari)
                </p>
                <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-700">
                  <li>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Share className="inline h-3.5 w-3.5" aria-hidden="true" />
                      Share
                    </span>{' '}
                    button in Safari&apos;s bottom toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> — Vardaan Health launches full-screen
                    like a native iOS app.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">
                  Quick Install on Android / Chrome / Edge
                </p>
                <ol className="list-decimal space-y-1.5 pl-5">
                  <li>
                    Open your browser menu (<strong>⋮</strong>) or address-bar
                    install icon.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or{' '}
                    <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    Launch <strong>Vardaan</strong> directly from your home screen
                    with offline support and 1-tap booking shortcuts.
                  </li>
                </ol>
                <p className="pt-1 text-[11px] text-slate-500">
                  Native Google Play Store (Android) and Apple App Store (iOS)
                  packages are bundled under package ID{' '}
                  <span className="font-mono text-slate-700">
                    com.vardaanhealthservice.app
                  </span>
                  .
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#0F766E] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
