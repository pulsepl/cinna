export type Visibility = 'public' | 'network' | 'private';
export type SkillLevel = 'new' | 'beginner' | 'intermediate' | 'advanced' | 'competitive' | 'elite';
export type AccountStatus = 'active' | 'restricted' | 'suspended';

export interface Sport { id: string; name: string; category: string; positions: string[] }
export interface SportPick { sport_id: string; name?: string; skill_level: SkillLevel; positions: string[]; is_primary: boolean }

export interface Preferences {
  availability: string[];
  play_styles: string[];
  travel_km: number | null;
  competitive_level: 'recreational' | 'competitive' | 'both' | null;
  motorsport_interests: string[];
  recruitment_preference: 'not_now' | 'open_later';
}

export interface Account {
  id: string;
  email: string | null;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  bio: string | null;
  location_label: string | null;
  avatar_path: string | null;
  cover_path: string | null;
  visibility: Visibility;
  show_location: boolean;
  status: AccountStatus;
  onboarded_at: string | null;
  created_at: string;
  username_changed_at: string | null;
  date_of_birth: string | null;
  is_minor: boolean;
  marketing_email: boolean;
  sports: SportPick[];
  preferences: Preferences;
  roles: string[];
}

export interface PublicProfile {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string;
  bio: string | null;
  location_label: string | null;
  avatar_path: string | null;
  cover_path: string | null;
  sports: SportPick[];
  member_since: string;
  is_self: boolean;
  visibility: Visibility | null;
}

export interface SessionInfo { id: string; created_at: string; last_active_at: string; user_agent: string | null; ip: string | null; aal: string | null; is_current: boolean }
export interface Access { roles: string[]; aal: 'aal1' | 'aal2'; is_admin: boolean }

export interface AdminOverview {
  generated_at: string; accounts: number; email_confirmed: number; onboarded: number; signups_7d: number; signups_30d: number;
  restricted_or_suspended: number; minors: number; admins: number;
  daily_signups: { day: string; count: number }[];
  top_sports: { sport_id: string; name: string; athletes: number }[];
  recent_accounts: { username: string; created_at: string; onboarded: boolean }[];
}
export interface AdminAccount {
  id: string; username: string; name: string; email: string | null; email_confirmed: boolean; created_at: string;
  last_sign_in_at: string | null; onboarded: boolean; status: AccountStatus; is_minor: boolean; roles: string[];
}
export interface AuditEntry { id: number; at: string; action: string; target_type: string | null; target_id: string | null; detail: Record<string, unknown>; actor: string }
