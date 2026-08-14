import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as AuthSession from "expo-auth-session";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";

const STORAGE_KEY = "spotify_session_v1";
const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_API_URL = "https://api.spotify.com/v1";
const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-read-recently-played",
  "user-top-read",
  "playlist-read-private",
].join(" ");

const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? "";
const REDIRECT_SCHEME =
  process.env.EXPO_PUBLIC_SPOTIFY_REDIRECT_SCHEME ?? "spotifystats";
const REDIRECT_URI = AuthSession.makeRedirectUri({
  scheme: REDIRECT_SCHEME,
  path: "callback",
});

console.log("SPOTIFY REDIRECT URI:", REDIRECT_URI);

type SpotifySession = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  tokenType: string;
  scope: string;
};

type SpotifyProfile = {
  id: string;
  display_name: string;
  email?: string;
  country?: string;
  product?: string;
  images?: Array<{ url?: string }>;
  href?: string;
};

type SpotifyArtist = {
  id: string;
  name: string;
  genres?: string[];
  images?: Array<{ url?: string }>;
  popularity?: number;
};

type SpotifyTrack = {
  id: string;
  name: string;
  duration_ms?: number;
  album?: { name?: string; images?: Array<{ url?: string }> };
  artists?: Array<{ name?: string }>;
  preview_url?: string | null;
};

type SpotifyCurrentPlayback = {
  is_playing: boolean;
  item?: SpotifyTrack | null;
  progress_ms?: number | null;
  timestamp?: number;
};

type SpotifyRecentlyPlayed = {
  items?: Array<{ track: SpotifyTrack; played_at: string }>;
};

type SpotifyTopResponse<T> = {
  items: T[];
};

type DashboardData = {
  profile: SpotifyProfile | null;
  currentTrack: SpotifyCurrentPlayback | null;
  recentTracks: SpotifyTrack[];
  topTracks: SpotifyTrack[];
  topArtists: SpotifyArtist[];
};

const generateRandomString = (length: number) => {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};


const generateCodeVerifier = () => generateRandomString(64);

const generateCodeChallenge = async (codeVerifier: string) => {
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    codeVerifier,
    {
      encoding: Crypto.CryptoEncoding.BASE64,
    },
  );

  return digest
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

const persistSession = async (session: SpotifySession) => {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(session));
};

const clearSession = async () => {
  await SecureStore.deleteItemAsync(STORAGE_KEY);
};

const getStoredSession = async (): Promise<SpotifySession | null> => {
  const raw = await SecureStore.getItemAsync(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as SpotifySession;
  } catch {
    return null;
  }
};

const toMinutes = (milliseconds?: number) => {
  if (!milliseconds) {
    return "0 min";
  }

  const totalMinutes = Math.round(milliseconds / 60000);
  return `${totalMinutes} min`;
};

async function makeSpotifyRequest<T>(token: string, path: string): Promise<T> {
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

async function getInitialDashboardData(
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

export default function App() {
  const [session, setSession] = useState<SpotifySession | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData>({
    profile: null,
    currentTrack: null,
    recentTracks: [],
    topTracks: [],
    topArtists: [],
  });
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadStoredSession = async () => {
    try {
      const stored = await getStoredSession();
      if (!stored) {
        setLoading(false);
        return;
      }

      if (Date.now() >= stored.expiresAt - 60_000) {
        setSession(null);
        setLoading(false);
        return;
      }

      setSession(stored);
      const data = await getInitialDashboardData(stored);
      setDashboard(data);
    } catch (error) {
      console.error(error);
      setErrorMessage("Stored Spotify session could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStoredSession();
  }, []);

  useEffect(() => {
    if (!session) {
      return;
    }

    const refreshData = async () => {
      try {
        const data = await getInitialDashboardData(session);
        setDashboard(data);
      } catch (error) {
        console.error(error);
        setErrorMessage("Spotify data could not be refreshed.");
      }
    };

    void refreshData();
  }, [session]);

  const handleSpotifyLogin = async () => {
    if (!CLIENT_ID) {
      setErrorMessage(
        "Add EXPO_PUBLIC_SPOTIFY_CLIENT_ID to your environment before logging in.",
      );
      return;
    }

    try {
      setAuthLoading(true);
      setErrorMessage(null);

      const state = generateRandomString(16);
      const codeVerifier = generateCodeVerifier();
      const codeChallenge = await generateCodeChallenge(codeVerifier);
      const authUrl = `${SPOTIFY_AUTH_URL}?${new URLSearchParams({
        client_id: CLIENT_ID,
        response_type: "code",
        redirect_uri: REDIRECT_URI,
        state,
        scope: SPOTIFY_SCOPES,
        code_challenge_method: "S256",
        code_challenge: codeChallenge,
      }).toString()}`;

      const authResult = await WebBrowser.openAuthSessionAsync(
        authUrl,
        REDIRECT_URI,
      );
      if (authResult.type !== "success") {
        setErrorMessage("Spotify login was canceled.");
        return;
      }

      const returnedUrl = new URL(authResult.url);
      const returnedCode = returnedUrl.searchParams.get("code");
      const returnedState = returnedUrl.searchParams.get("state");

      if (!returnedCode || returnedState !== state) {
        setErrorMessage("Spotify login response could not be verified.");
        return;
      }

      const tokenResponse = await fetch(SPOTIFY_TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          grant_type: "authorization_code",
          code: returnedCode,
          redirect_uri: REDIRECT_URI,
          code_verifier: codeVerifier,
        }).toString(),
      });

      if (!tokenResponse.ok) {
        const body = await tokenResponse.text();
        throw new Error(body || "Token exchange failed.");
      }

      const tokenData = (await tokenResponse.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
        token_type?: string;
        scope?: string;
      };

      const nextSession: SpotifySession = {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
        tokenType: tokenData.token_type ?? "Bearer",
        scope: tokenData.scope ?? SPOTIFY_SCOPES,
      };

      await persistSession(nextSession);
      setSession(nextSession);
      const data = await getInitialDashboardData(nextSession);
      setDashboard(data);
    } catch (error) {
      console.error(error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Spotify login failed. Please try again.",
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await clearSession();
    setSession(null);
    setDashboard({
      profile: null,
      currentTrack: null,
      recentTracks: [],
      topTracks: [],
      topArtists: [],
    });
    setErrorMessage(null);
  };

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#1db954" />
        <Text style={styles.loadingText}>Loading Spotify profile…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!session || !dashboard.profile ? (
        <View style={styles.loginCard}>
          <Text style={styles.kicker}>Spotify Listening Stats</Text>
          <Text style={styles.logo}>♪</Text>
          <Text style={styles.title}>Spotify’a bağlan</Text>
          <Text style={styles.subtitle}>
            Dinleme verilerini çekmek için Spotify hesabınıza bağlanın.
          </Text>

          <TouchableOpacity
            style={[
              styles.primaryButton,
              authLoading && styles.primaryButtonDisabled,
            ]}
            onPress={handleSpotifyLogin}
            disabled={authLoading}
          >
            {authLoading ? (
              <ActivityIndicator color="#08140d" />
            ) : (
              <Text style={styles.primaryButtonText}>
                Spotify ile giriş yap
              </Text>
            )}
          </TouchableOpacity>

          {errorMessage ? (
            <Text style={styles.errorText}>{errorMessage}</Text>
          ) : null}

          <Text style={styles.helperText}>
            PKCE akışı ile güvenli OAuth kullanılır. Spotify uygulama ID’nizi
            .env içerisine ekleyin.
          </Text>
        </View>
      ) : (
        <View style={styles.dashboardContainer}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.kicker}>Spotify profile</Text>
              <Text style={styles.displayName}>
                {dashboard.profile.display_name}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={handleLogout}
            >
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.profileCard}>
            {dashboard.profile.images && dashboard.profile.images[0]?.url ? (
              <Image
                source={{ uri: dashboard.profile.images[0].url }}
                style={styles.avatar}
              />
            ) : null}
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>
                {dashboard.profile.display_name}
              </Text>
              <Text style={styles.profileMeta}>
                {dashboard.profile.email ?? "Spotify user"}
              </Text>
              <Text style={styles.profileMeta}>
                Country: {dashboard.profile.country ?? "N/A"}
              </Text>
              <Text style={styles.profileMeta}>
                Product: {dashboard.profile.product ?? "N/A"}
              </Text>
            </View>
          </View>

          <View style={styles.cardList}>
            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Now Playing</Text>
              <Text style={styles.metricValue} numberOfLines={2}>
                {dashboard.currentTrack?.item?.name ??
                  "Nothing is playing right now"}
              </Text>
              <Text style={styles.metricMeta}>
                {dashboard.currentTrack?.item?.artists
                  ?.map((artist) => artist.name)
                  .join(", ") ?? "—"}
              </Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Recent Tracks</Text>
              <Text style={styles.metricValue}>
                {dashboard.recentTracks.length}
              </Text>
              <Text style={styles.metricMeta}>
                Latest songs captured from Spotify
              </Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Top Tracks</Text>
              <Text style={styles.metricValue}>
                {dashboard.topTracks.length}
              </Text>
              <Text style={styles.metricMeta}>Medium-term favorite songs</Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={styles.metricLabel}>Top Artists</Text>
              <Text style={styles.metricValue}>
                {dashboard.topArtists.length}
              </Text>
              <Text style={styles.metricMeta}>Most listened artists</Text>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Now playing</Text>
            {dashboard.currentTrack?.item ? (
              <>
                <Text style={styles.songTitle}>
                  {dashboard.currentTrack.item.name}
                </Text>
                <Text style={styles.songMeta}>
                  {dashboard.currentTrack.item.artists
                    ?.map((artist) => artist.name)
                    .join(", ")}
                </Text>
                <Text style={styles.songMeta}>
                  {dashboard.currentTrack.item.album?.name ?? "Album"} •{" "}
                  {toMinutes(dashboard.currentTrack.item.duration_ms)}
                </Text>
              </>
            ) : (
              <Text style={styles.emptyState}>No active playback found.</Text>
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Recently played</Text>
            {dashboard.recentTracks.length ? (
              dashboard.recentTracks.map((track) => (
                <View key={track.id} style={styles.listRow}>
                  <Text style={styles.listRowText} numberOfLines={1}>
                    {track.name}
                  </Text>
                  <Text style={styles.listRowMeta} numberOfLines={1}>
                    {track.artists?.map((artist) => artist.name).join(", ")}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyState}>No recent tracks available.</Text>
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Top tracks</Text>
            {dashboard.topTracks.length ? (
              dashboard.topTracks.map((track) => (
                <View key={track.id} style={styles.listRow}>
                  <Text style={styles.listRowText} numberOfLines={1}>
                    {track.name}
                  </Text>
                  <Text style={styles.listRowMeta} numberOfLines={1}>
                    {track.artists?.map((artist) => artist.name).join(", ")}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyState}>No top tracks available.</Text>
            )}
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Top artists</Text>
            {dashboard.topArtists.length ? (
              dashboard.topArtists.map((artist) => (
                <View key={artist.id} style={styles.listRow}>
                  <Text style={styles.listRowText} numberOfLines={1}>
                    {artist.name}
                  </Text>
                  <Text style={styles.listRowMeta} numberOfLines={1}>
                    {artist.genres?.slice(0, 2).join(", ") || "Artist"}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyState}>No top artists available.</Text>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#07130e",
    padding: 24,
    paddingTop: 64,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#07130e",
  },
  loadingText: {
    marginTop: 12,
    color: "#dfeee8",
    fontSize: 16,
  },
  loginCard: {
    backgroundColor: "#0d1f18",
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    borderColor: "#1d3f3a",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 520,
  },
  kicker: {
    color: "#1db954",
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    marginBottom: 18,
    fontWeight: "700",
  },
  logo: {
    fontSize: 64,
    marginBottom: 12,
    color: "#1db954",
  },
  title: {
    color: "#eefaf3",
    fontSize: 30,
    fontWeight: "700",
    marginBottom: 10,
  },
  subtitle: {
    color: "#cce3d8",
    fontSize: 16,
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 24,
  },
  primaryButton: {
    backgroundColor: "#1db954",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: "#08140d",
    fontWeight: "700",
    fontSize: 16,
  },
  errorText: {
    color: "#ffb4b4",
    marginTop: 16,
    textAlign: "center",
    fontSize: 14,
  },
  helperText: {
    marginTop: 18,
    color: "#a8c3b6",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  dashboardContainer: {
    gap: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  displayName: {
    color: "#eefaf3",
    fontSize: 28,
    fontWeight: "700",
  },
  logoutButton: {
    backgroundColor: "#142d25",
    borderColor: "#2d4a42",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  logoutText: {
    color: "#dfeee8",
    fontWeight: "600",
  },
  profileCard: {
    backgroundColor: "#0d1f18",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#1d3f3a",
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#173729",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 22,
    color: "#eefaf3",
    fontWeight: "700",
  },
  profileMeta: {
    color: "#bfd9cb",
    marginTop: 4,
    fontSize: 13,
  },
  cardList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  metricCard: {
    backgroundColor: "#0d1f18",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#1d3f3a",
    padding: 16,
    width: "48%",
    minHeight: 120,
  },
  metricLabel: {
    color: "#8bc7aa",
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  metricValue: {
    color: "#eefaf3",
    fontSize: 26,
    fontWeight: "700",
    marginBottom: 4,
  },
  metricMeta: {
    color: "#bfd9cb",
    fontSize: 12,
    lineHeight: 18,
  },
  sectionCard: {
    backgroundColor: "#0d1f18",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#1d3f3a",
  },
  sectionTitle: {
    color: "#eefaf3",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
  },
  songTitle: {
    color: "#eefaf3",
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 6,
  },
  songMeta: {
    color: "#bfd9cb",
    fontSize: 13,
    lineHeight: 18,
  },
  listRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#173729",
  },
  listRowText: {
    color: "#eefaf3",
    fontSize: 15,
    fontWeight: "600",
  },
  listRowMeta: {
    color: "#bfd9cb",
    fontSize: 12,
    marginTop: 4,
  },
  emptyState: {
    color: "#bfd9cb",
    fontSize: 14,
  },
});
