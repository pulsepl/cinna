// Turns API and auth errors into plain-language messages. The database reports stable codes
// (e.g. "username_unavailable"); Supabase Auth reports its own codes (e.g. "invalid_credentials").
export class ApiError extends Error {
  constructor(public code: string, message: string, public hint: string | null = null, public status = 0) { super(message); }
}

const COPY: Record<string, string> = {
  // database
  username_unavailable: 'That username is taken. Try another.',
  username_invalid: 'Usernames are 3 to 24 lowercase letters, numbers or underscores, and can’t be only numbers or reserved words.',
  username_change_too_soon: 'You changed your username recently. You can change it again on {hint}.',
  profile_invalid: 'Something in your profile is too long or has characters we can’t accept.',
  sports_invalid: 'One of those sports couldn’t be saved.',
  sport_unknown: 'That sport isn’t available.',
  position_invalid: 'That position doesn’t belong to that sport.',
  too_many_sports: 'You can add up to 10 sports.',
  preferences_invalid: 'One of those preferences couldn’t be saved.',
  visibility_not_allowed_for_minors: 'Profiles of members under 18 stay private for now.',
  date_of_birth_required: 'Add your date of birth to continue.',
  date_of_birth_invalid: 'That date of birth doesn’t look right.',
  not_eligible: 'Cinna accounts are for people 16 and over.',
  account_not_active: 'Your account is restricted, so changes are paused. Contact support from the Help centre.',
  account_not_found: 'We couldn’t find your account. Sign in again.',
  confirmation_mismatch: 'Type your username exactly to confirm.',
  admin_account: 'Remove the admin role from this account before deleting it.',
  not_signed_in: 'Sign in to continue.',
  not_authorized: 'You don’t have access to this.',
  mfa_required: 'Verify with your authenticator app to continue.',
  required_consent: 'That consent is required to keep an account. To withdraw it, delete your account.',
  invalid_input: 'Something went wrong with that request.',
  // Supabase Auth
  invalid_credentials: 'That email and password don’t match an account.',
  email_not_confirmed: 'Confirm your email first. We can send the link again.',
  weak_password: 'Choose a password of at least 10 characters.',
  same_password: 'Your new password must be different from your current one.',
  over_email_send_rate_limit: 'Too many emails have been sent. Wait a few minutes, then try again.',
  over_request_rate_limit: 'Too many attempts. Wait a minute, then try again.',
  otp_expired: 'This link has expired or has already been used.',
  email_exists: 'That email is already used by another account.',
  email_address_invalid: 'That email address doesn’t look right.',
  email_address_not_authorized: 'Email delivery isn’t switched on for this address yet. Cinna’s email service is being set up.',
  mfa_verification_failed: 'That code didn’t work. Check your authenticator app and try again.',
  reauthentication_needed: 'For security, sign in again before changing your password.',
  unexpected_failure: 'We couldn’t create your account. Check your details and try again.',
};

export function friendly(err: unknown): string {
  if (!err) return '';
  const e = err as { code?: string; message?: string; hint?: string | null; error_code?: string };
  const code = e.code ?? e.error_code ?? '';
  const msg = e.message ?? String(err);
  const key = COPY[msg] ? msg : COPY[code] ? code : '';
  if (key) return COPY[key].replace('{hint}', e.hint ?? '');
  if (/Database error saving new user/i.test(msg)) return COPY.unexpected_failure;
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Can’t reach Cinna right now. Check your connection and try again.';
  if (/you can only request this after/i.test(msg)) return msg.replace(/^For security purposes, /, '');
  return 'Something went wrong. Please try again.';
}
