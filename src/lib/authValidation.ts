/** Shared client-side validation helpers for the auth flows. */

export const BD_MOBILE_HINT = "01XXXXXXXXX (11 digits)";

/** Normalizes a Bangladeshi mobile number to local 01XXXXXXXXX form. */
export function normalizeBdMobile(input: string): string {
  const digits = (input || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("880")) return "0" + digits.slice(3);
  if (digits.length === 10 && digits.startsWith("1")) return "0" + digits;
  return digits;
}

export function isValidBdMobile(input: string): boolean {
  return /^01[3-9]\d{8}$/.test(normalizeBdMobile(input));
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((input || "").trim());
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  problems: string[];
}

export function checkPasswordStrength(password: string): PasswordStrength {
  const pw = password || "";
  const problems: string[] = [];
  if (pw.length < 8) problems.push("কমপক্ষে ৮ অক্ষর দিন");
  if (!/[a-z]/.test(pw)) problems.push("একটি ছোট হাতের অক্ষর দিন");
  if (!/[A-Z]/.test(pw)) problems.push("একটি বড় হাতের অক্ষর দিন");
  if (!/[0-9]/.test(pw)) problems.push("একটি সংখ্যা দিন");

  const score = Math.max(0, 4 - problems.length) as 0 | 1 | 2 | 3 | 4;
  const label = ["খুব দুর্বল", "দুর্বল", "মাঝারি", "ভালো", "শক্তিশালী"][score];
  return { score, label, problems };
}

export function isStrongPassword(password: string): boolean {
  return checkPasswordStrength(password).problems.length === 0;
}
