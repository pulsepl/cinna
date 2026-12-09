// Mirrors the database's rules so people get instant feedback. The database still decides.
export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const RESERVED = /^(admin|administrator|root|system|support|help|api|app|www|mail|email|settings|account|accounts|login|logout|signin|signup|register|auth|staff|team|security|privacy|terms|about|null|undefined|me|moderator|mod|hq|business|partners|scout|scouts|motorsport|discover|events|clubs|messages|network|profile|profiles|search|status|test|official|verified)$|^c[i1]nna(_.*)?$|(^|_)(official|admin|support)(_|$)/;

export function usernameProblem(u: string): string | null {
  if (!u) return 'Choose a username.';
  if (!USERNAME_RE.test(u)) return 'Use 3 to 24 lowercase letters, numbers or underscores.';
  if (/^[0-9_]+$/.test(u)) return 'Usernames can’t be only numbers.';
  if (RESERVED.test(u)) return 'That username is reserved.';
  return null;
}

export function passwordProblem(p: string, email = ''): string | null {
  if (p.length < 10) return 'Use at least 10 characters.';
  if (p.length > 72) return 'Use 72 characters or fewer.';
  if (email && p.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) return 'Don’t use your email in your password.';
  if (/^(.)\1+$/.test(p) || /^(0123456789|1234567890|password\d*|qwertyuiop)/i.test(p)) return 'That password is too easy to guess.';
  return null;
}

export function nameProblem(n: string): string | null {
  const t = n.trim();
  if (!t) return 'Required.';
  if (t.length > 50) return 'Use 50 characters or fewer.';
  return null;
}

export function ageOn(dob: string, today = new Date()): number {
  const [y, m, d] = dob.split('-').map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1;
  return age;
}

export function dobProblem(dob: string, minAge: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return 'Enter your date of birth.';
  const age = ageOn(dob);
  if (Number.isNaN(age) || age > 120 || new Date(dob) > new Date()) return 'That date doesn’t look right.';
  if (age < minAge) return `Cinna accounts are for people ${minAge} and over.`;
  return null;
}

export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
