export type SpotifySession = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  tokenType: string;
  scope: string;
};

export type SpotifyProfile = {
  id: string;
  display_name: string;
  email?: string;
  country?: string;
  product?: string;
  images?: Array<{ url?: string }>;
  href?: string;
};

export type SpotifyArtist = {
  id: string;
  name: string;
  genres?: string[];
  images?: Array<{ url?: string }>;
  popularity?: number;
};

export type SpotifyTrack = {
  id: string;
  name: string;
  duration_ms?: number;
  album?: { name?: string; images?: Array<{ url?: string }> };
  artists?: Array<{ name?: string }>;
  preview_url?: string | null;
};

export type SpotifyCurrentPlayback = {
  is_playing: boolean;
  item?: SpotifyTrack | null;
  progress_ms?: number | null;
  timestamp?: number;
};

export type SpotifyRecentlyPlayed = {
  items?: Array<{ track: SpotifyTrack; played_at: string }>;
};

export type SpotifyTopResponse<T> = {
  items: T[];
};

export type DashboardData = {
  profile: SpotifyProfile | null;
  currentTrack: SpotifyCurrentPlayback | null;
  recentTracks: SpotifyTrack[];
  topTracks: SpotifyTrack[];
  topArtists: SpotifyArtist[];
};
