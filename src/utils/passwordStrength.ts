export interface PasswordRuleChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  noWhitespace: boolean;
  notCommon: boolean;
  notContainsPhone: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  isValid: boolean;
  checks: PasswordRuleChecks;
  errors: string[];
}

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  'passw0rd',
  '123456',
  '12345678',
  'qwerty',
  'admin123',
  'welcome',
  'vardaan123',
  'letmein',
  'iloveyou',
  'abc123',
];

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export function evaluatePasswordStrength(
  password: string,
  phoneInput?: string
): PasswordStrengthResult {
  const pwd = String(password || '');
  const lower = pwd.toLowerCase();
  const cleanPhoneDigits = String(phoneInput || '').replace(/\D/g, '').slice(-10);

  const checks: PasswordRuleChecks = {
    minLength: pwd.length >= PASSWORD_MIN_LENGTH && pwd.length <= PASSWORD_MAX_LENGTH,
    hasUppercase: /[A-Z]/.test(pwd),
    hasLowercase: /[a-z]/.test(pwd),
    hasNumber: /[0-9]/.test(pwd),
    hasSpecial: /[^A-Za-z0-9\s]/.test(pwd),
    noWhitespace: pwd.length > 0 && !/\s/.test(pwd),
    notCommon:
      pwd.length > 0 &&
      !COMMON_WEAK_SUBSTRINGS.some((weak) => lower.includes(weak)),
    notContainsPhone:
      cleanPhoneDigits.length < 6 ||
      (!pwd.includes(cleanPhoneDigits) &&
        !pwd.includes(cleanPhoneDigits.slice(-6))),
  };

  const errors: string[] = [];
  if (pwd.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
  }
  if (pwd.length > PASSWORD_MAX_LENGTH) {
    errors.push(`Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`);
  }
  if (!checks.hasUppercase) {
    errors.push('Include at least one uppercase letter (A–Z).');
  }
  if (!checks.hasLowercase) {
    errors.push('Include at least one lowercase letter (a–z).');
  }
  if (!checks.hasNumber) {
    errors.push('Include at least one number (0–9).');
  }
  if (!checks.hasSpecial) {
    errors.push('Include at least one special character (e.g., !@#$%^&*).');
  }
  if (!checks.noWhitespace && pwd.length > 0) {
    errors.push('Password must not contain spaces.');
  }
  if (!checks.notCommon && pwd.length > 0) {
    errors.push('Avoid common words or predictable sequences.');
  }
  if (!checks.notContainsPhone) {
    errors.push('Password must not contain your mobile number.');
  }

  const isValid =
    checks.minLength &&
    checks.hasUppercase &&
    checks.hasLowercase &&
    checks.hasNumber &&
    checks.hasSpecial &&
    checks.noWhitespace &&
    checks.notCommon &&
    checks.notContainsPhone;

  let points = 0;
  if (checks.minLength) points += 1;
  if (checks.hasUppercase && checks.hasLowercase) points += 1;
  if (checks.hasNumber && checks.hasSpecial) points += 1;
  if (isValid && pwd.length >= 14) points += 1;

  if (!pwd) {
    return { score: 0, label: 'Very Weak', isValid: false, checks, errors };
  }

  if (!checks.notCommon || !checks.notContainsPhone || !checks.noWhitespace) {
    points = Math.min(points, 1);
  }

  const score = Math.max(0, Math.min(4, points)) as 0 | 1 | 2 | 3 | 4;
  const labelMap: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very Strong',
  };

  return {
    score,
    label: isValid ? (pwd.length >= 14 ? 'Very Strong' : 'Strong') : labelMap[score],
    isValid,
    checks,
    errors,
  };
}
