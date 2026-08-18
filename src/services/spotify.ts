import type {
  DashboardData,
  SpotifyArtist,
  SpotifyCurrentPlayback,
  SpotifyProfile,
  SpotifyRecentlyPlayed,
  SpotifySession,
  SpotifyTopResponse,
  SpotifyTrack,
} from "../types/spotify";

export const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
export const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
export const SPOTIFY_API_URL = "https://api.spotify.com/v1";
export const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-read-recently-played",
  "user-top-read",
  "playlist-read-private",
].join(" ");

export async function makeSpotifyRequest<T>(
  token: string,
  path: string,
): Promise<T> {
  const response = await fetch(`${SPOTIFY_API_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Spotify API request failed (${response.status}): ${body}`);
  }

  return (await response.json()) as T;
}

export async function getInitialDashboardData(
  session: SpotifySession,
): Promise<DashboardData> {
  const [profile, currentTrack, recentTracks, topTracks, topArtists] =
    await Promise.all([
      makeSpotifyRequest<SpotifyProfile>(session.accessToken, "/me"),
      makeSpotifyRequest<SpotifyCurrentPlayback | null>(
        session.accessToken,
        "/me/player/currently-playing",
      ).catch(() => null),
      makeSpotifyRequest<SpotifyRecentlyPlayed>(
        session.accessToken,
        "/me/player/recently-played?limit=5",
      ).then((data) => data.items?.map((item) => item.track) ?? []),
      makeSpotifyRequest<SpotifyTopResponse<SpotifyTrack>>(
        session.accessToken,
        "/me/top/tracks?limit=5&time_range=medium_term",
      ).then((data) => data.items ?? []),
      makeSpotifyRequest<SpotifyTopResponse<SpotifyArtist>>(
        session.accessToken,
        "/me/top/artists?limit=5&time_range=medium_term",
      ).then((data) => data.items ?? []),
    ]);

  return {
    profile,
    currentTrack,
    recentTracks,
    topTracks,
    topArtists,
  };
}
