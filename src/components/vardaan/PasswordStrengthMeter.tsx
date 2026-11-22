import { Check, X } from 'lucide-react';
import {
  evaluatePasswordStrength,
  PASSWORD_MIN_LENGTH,
} from '../../utils/passwordStrength';

interface PasswordStrengthMeterProps {
  password: string;
  phone?: string;
}

const BAR_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-slate-200',
  1: 'bg-red-500',
  2: 'bg-amber-500',
  3: 'bg-[#0F766E]',
  4: 'bg-emerald-600',
};

const LABEL_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'text-slate-500',
  1: 'text-red-700',
  2: 'text-amber-700',
  3: 'text-[#0F766E]',
  4: 'text-emerald-700',
};

export function PasswordStrengthMeter({
  password,
  phone,
}: PasswordStrengthMeterProps) {
  const result = evaluatePasswordStrength(password, phone);
  const rules = [
    { key: 'len', ok: result.checks.minLength, label: `${PASSWORD_MIN_LENGTH}+ characters` },
    { key: 'upper', ok: result.checks.hasUppercase, label: 'Uppercase (A–Z)' },
    { key: 'lower', ok: result.checks.hasLowercase, label: 'Lowercase (a–z)' },
    { key: 'num', ok: result.checks.hasNumber, label: 'Number (0–9)' },
    { key: 'sym', ok: result.checks.hasSpecial, label: 'Special (!@#$%)' },
    {
      key: 'safe',
      ok:
        result.checks.noWhitespace &&
        result.checks.notCommon &&
        result.checks.notContainsPhone,
      label: 'No spaces, common words, or mobile no.',
    },
  ];

  return (
    <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-600">Password strength</span>
        <span className={`font-semibold ${LABEL_COLORS[result.score]}`}>
          {password ? result.label : 'Enter a strong password'}
        </span>
      </div>

      <div
        className="mt-2 grid grid-cols-4 gap-1.5"
        aria-hidden="true"
      >
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-colors ${
              password && result.score >= segment
                ? BAR_COLORS[result.score]
                : 'bg-slate-200'
            }`}
          />
        ))}
      </div>

      <ul className="mt-2.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {rules.map((rule) => (
          <li
            key={rule.key}
            className={`flex items-center gap-1.5 text-[11px] font-medium ${
              rule.ok ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {rule.ok ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <X className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
