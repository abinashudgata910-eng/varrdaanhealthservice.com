import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Download, RotateCcw } from 'lucide-react';
import { INTERVIEW_QUESTIONS } from '../../data/defaultStore';
import { AccentPalette, AccentThemeId, Product, StoreConfig } from '../../types/store';
import { generateProjectBriefMarkdown } from '../../utils/staticSiteGenerator';

interface DiscoveryInterviewTabProps {
  store: StoreConfig;
  products: Product[];
  palette: AccentPalette;
  onUpdateStore: (patch: Partial<StoreConfig>) => void;
  onGoToExport: () => void;
}

export function DiscoveryInterviewTab({
  store,
  products,
  palette,
  onUpdateStore,
  onGoToExport,
}: DiscoveryInterviewTabProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const currentQ = INTERVIEW_QUESTIONS[stepIndex];

  const getCurrentValue = (fieldId: string): string => {
    const val = store[fieldId as keyof StoreConfig];
    return val !== undefined && val !== null ? String(val) : '';
  };

  const applyAnswer = (fieldId: string, rawValue: string) => {
    setConfirmed(false);
    if (fieldId === 'accentTheme') {
      const valid: AccentThemeId[] = ['indigo', 'verdigris', 'noir', 'ochre'];
      const chosen = valid.includes(rawValue as AccentThemeId)
        ? (rawValue as AccentThemeId)
        : 'indigo';
      onUpdateStore({ accentTheme: chosen });
      return;
    }
    if (fieldId === 'freeShippingThreshold') {
      const parsed = Math.max(0, Number(rawValue.replace(/\D/g, '')) || 0);
      onUpdateStore({ freeShippingThreshold: parsed });
      return;
    }
    if (fieldId === 'whatsappNumber') {
      const digits = rawValue.replace(/\D/g, '');
      const display =
        digits.length >= 12
          ? `+${digits.slice(0, 2)} ${digits.slice(2, 7)} ${digits.slice(7, 12)}`
          : rawValue;
      onUpdateStore({ whatsappNumber: digits || store.whatsappNumber, phoneDisplay: display });
      return;
    }
    if (fieldId === 'name') {
      const cleanName = rawValue.trim() || store.name;
      onUpdateStore({ name: cleanName });
      return;
    }
    onUpdateStore({ [fieldId]: rawValue } as Partial<StoreConfig>);
  };

  const handleDownloadBrief = () => {
    const md = generateProjectBriefMarkdown(store, products);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'PROJECT_BRIEF.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (showSummary) {
    const briefMarkdown = generateProjectBriefMarkdown(store, products);
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-6">
          <div>
            <p className="text-xs font-medium text-zinc-500">
              Discovery Complete · Live Storefront Updated
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
              Project Brief Summary — {store.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowSummary(false);
              setStepIndex(0);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:border-zinc-900 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit Answers</span>
          </button>
        </div>

        <pre className="mt-6 max-h-[380px] overflow-auto rounded-xl border border-zinc-200 bg-zinc-50 p-5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-800">
          {briefMarkdown}
        </pre>

        <div className="mt-6 rounded-xl bg-zinc-50 p-5">
          <p className="text-base font-semibold text-zinc-950">
            Kya ye sahi hai? Koi change karna hai?
          </p>
          <p className="mt-1 text-sm text-zinc-600">
            Confirm to lock in your PROJECT_BRIEF.md, or go back to adjust any answer.
            Every change is already live on your storefront preview.
          </p>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setConfirmed(true)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer ${
                confirmed ? 'bg-emerald-700 text-white' : palette.primary
              }`}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{confirmed ? 'Brief Confirmed' : 'Haan, Ye Sahi Hai (Confirm Brief)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBrief}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 hover:border-zinc-900 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download PROJECT_BRIEF.md</span>
            </button>

            {confirmed && (
              <button
                type="button"
                onClick={onGoToExport}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-900 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <span>Proceed to Static HTML/CSS/JS Export</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentValue = getCurrentValue(currentQ.id);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
      {/* Progress Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-5">
        <div>
          <p className="text-xs font-medium text-zinc-500 tabular-nums">
            Question {currentQ.step} of {INTERVIEW_QUESTIONS.length} · {currentQ.area}
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
            {currentQ.question}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setShowSummary(true)}
          className="text-xs font-semibold text-zinc-600 underline-offset-4 hover:text-zinc-950 hover:underline cursor-pointer"
        >
          Jump to PROJECT_BRIEF.md
        </button>
      </div>

      {/* Progress Bar */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className="h-full rounded-full bg-zinc-900 transition-all duration-200"
          style={{
            width: `${Math.round(((stepIndex + 1) / INTERVIEW_QUESTIONS.length) * 100)}%`,
          }}
        />
      </div>

      <p className="mt-5 text-sm text-zinc-600">{currentQ.helper}</p>

      {/* A / B / C / D Suggested Options */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {currentQ.options.map((opt) => {
          const isSelected = currentValue === opt.value;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => applyAnswer(currentQ.id, opt.value)}
              aria-pressed={isSelected}
              className={`flex min-h-[52px] items-start gap-3 rounded-xl border p-4 text-left text-sm transition-colors cursor-pointer ${
                isSelected
                  ? `${palette.borderAccent} ${palette.softBg} text-zinc-950`
                  : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
              }`}
            >
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-white font-mono text-xs font-semibold text-zinc-800">
                {opt.key}
              </span>
              <span className="leading-snug font-medium">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Free-text custom answer */}
      {currentQ.id !== 'accentTheme' && (
        <div className="mt-5">
          <label
            htmlFor="interview-custom-input"
            className="block text-xs font-semibold text-zinc-800"
          >
            Or type your own answer (updates storefront live)
          </label>
          <input
            id="interview-custom-input"
            type="text"
            value={currentValue}
            onChange={(e) => applyAnswer(currentQ.id, e.target.value)}
            placeholder={currentQ.placeholder}
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-200 bg-white px-4 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
          />
        </div>
      )}

      {/* Navigation Controls */}
      <div className="mt-8 flex items-center justify-between gap-3 border-t border-zinc-200 pt-5">
        <button
          type="button"
          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          disabled={stepIndex === 0}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:border-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Previous</span>
        </button>

        {stepIndex < INTERVIEW_QUESTIONS.length - 1 ? (
          <button
            type="button"
            onClick={() => setStepIndex((i) => i + 1)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold cursor-pointer ${palette.primary}`}
          >
            <span>Next Question</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowSummary(true)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold cursor-pointer ${palette.primary}`}
          >
            <span>Review PROJECT_BRIEF.md</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
