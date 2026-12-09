import { sb } from './supabase';
import { ApiError } from './errors';
import type { Access, Account, AdminAccount, AdminOverview, AuditEntry, Preferences, PublicProfile, SessionInfo, Sport, SportPick, Visibility } from './types';

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error, status } = await sb().rpc(fn, args);
  if (error) throw new ApiError(error.code ?? '', error.message, error.hint ?? null, status);
  return data as T;
}

export type ProfilePatch = Partial<{ username: string; first_name: string; last_name: string; display_name: string | null; bio: string | null;
  location_label: string | null; show_location: boolean; visibility: Visibility; avatar_path: string | null; cover_path: string | null }>;

export const api = {
  listSports: () => call<Sport[]>('list_sports'),
  usernameAvailable: (username: string) => call<boolean>('username_available', { p_username: username }),
  getProfile: (username: string) => call<PublicProfile | null>('get_profile', { p_username: username }),
  me: () => call<Account>('get_my_account'),
  updateProfile: (p: ProfilePatch) => call<Account>('update_my_profile', { p }),
  setSports: (sports: Omit<SportPick, 'name'>[]) => call<Account>('set_my_sports', { p_sports: sports }),
  updatePreferences: (p: Partial<Preferences>) => call<Account>('update_my_preferences', { p }),
  setDateOfBirth: (date: string) => call<Account>('set_my_date_of_birth', { p_date_of_birth: date }),
  completeOnboarding: () => call<Account>('complete_onboarding'),
  recordConsent: (kind: 'marketing_email' | 'terms' | 'privacy' | 'community_guidelines', version: string, granted: boolean) =>
    call<Account>('record_consent', { p_kind: kind, p_version: version, p_granted: granted }),
  sessions: () => call<SessionInfo[]>('list_my_sessions'),
  exportData: () => call<unknown>('export_my_data'),
  deleteAccount: (confirm: string) => call<null>('delete_my_account', { p_confirm: confirm }),
  access: () => call<Access>('my_access'),
  admin: {
    overview: () => call<AdminOverview>('admin_overview'),
    accounts: (search: string | null, limit = 50, offset = 0) => call<{ total: number; items: AdminAccount[] }>('admin_list_accounts', { p_search: search, p_limit: limit, p_offset: offset }),
    setStatus: (user: string, status: 'active' | 'restricted' | 'suspended', reason: string) =>
      call<{ id: string; status: string }>('admin_set_account_status', { p_user: user, p_status: status, p_reason: reason }),
    audit: (limit = 100) => call<AuditEntry[]>('admin_audit_log', { p_limit: limit }),
  },
};
