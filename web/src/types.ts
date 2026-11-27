export type UserRole = 'admin' | 'user';

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  canAccessLocalMedia: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface OpenListAccount {
  id: number;
  label: string;
  baseUrl: string;
  authType: 'password' | 'token';
  username: string | null;
  rootPath: string;
  createdAt: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  hostId: number;
  hostName: string;
  hasPassword: boolean;
  controlMode: 'all' | 'host_only';
  currentItemId: number | null;
  currentTitle: string | null;
  onlineCount: number;
  createdAt: string;
}

export interface PlaylistItem {
  id: number;
  roomId: string;
  sourceType: 'openlist' | 'local' | 'web';
  title: string;
  sourceRef: string;
  openlistAccountId: number | null;
  addedByUserId: number;
  addedByName: string;
  meta: {
    useProxy?: boolean;
    referer?: string;
    userAgent?: string;
    subtitleUrl?: string;
    folderPath?: string;
  };
  sortOrder: number;
  createdAt: string;
}

export interface PlaybackState {
  itemId: number | null;
  isPlaying: boolean;
  baseTime: number;
  updatedAt: number;
  playbackRate: number;
  version: number;
  actor?: string;
}

export interface OnlineMember {
  userId: number;
  username: string;
  displayName: string;
  role: UserRole;
  isMuted: boolean;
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

export interface SubtitleTrack {
  id: string;
  label: string;
  format: 'vtt' | 'ass';
  url: string;
}

export interface PlayInfo {
  itemId: number;
  title: string;
  mode: 'direct' | 'hls' | 'flv' | 'remux-hls';
  playUrl: string;
  subtitles: SubtitleTrack[];
  probe: {
    formatName: string;
    duration: number;
    videoCodec: string | null;
    audioCodec: string | null;
    needsRemux: boolean;
  } | null;
}

export interface DanmakuSettings {
  enabled: boolean;
  opacity: number;
  fontSize: number;
  areaRatio: number; // 0.35, 0.6, 1.0
  speedSeconds: number;
}
