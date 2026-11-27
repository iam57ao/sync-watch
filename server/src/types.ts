export type UserRole = 'admin' | 'user';

export interface UserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  can_access_local_media: number;
  is_active: number;
  created_at: string;
}

export interface SafeUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  canAccessLocalMedia: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface OpenListAccountRow {
  id: number;
  user_id: number;
  label: string;
  base_url: string;
  auth_type: 'password' | 'token';
  username: string | null;
  secret_encrypted: string;
  root_path: string;
  created_at: string;
}

export interface RoomRow {
  id: string;
  name: string;
  host_id: number;
  password_hash: string | null;
  control_mode: 'all' | 'host_only';
  current_item_id: number | null;
  created_at: string;
}

export interface PlaylistItemRow {
  id: number;
  room_id: string;
  source_type: 'openlist' | 'local' | 'web';
  title: string;
  source_ref: string;
  openlist_account_id: number | null;
  added_by_user_id: number;
  meta_json: string | null;
  sort_order: number;
  created_at: string;
}

export interface RoomMemberPermissionRow {
  room_id: string;
  user_id: number;
  is_muted: number;
  is_banned: number;
}

export interface PlaybackState {
  itemId: number | null;
  isPlaying: boolean;
  baseTime: number;
  updatedAt: number;
  playbackRate: number;
  version: number;
}

export interface ChatMessage {
  id: string;
  userId: number;
  username: string;
  displayName: string;
  role: UserRole;
  text: string;
  isDanmaku: boolean;
  color: string;
  mode: 'scroll' | 'top' | 'bottom';
  timestamp: number;
  isSystem?: boolean;
}
