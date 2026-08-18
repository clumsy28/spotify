import * as SecureStore from "expo-secure-store";

import type { SpotifySession } from "../types/spotify";

const STORAGE_KEY = "spotify_session_v1";

export const persistSession = async (session: SpotifySession) => {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(session));
};

export const clearSession = async () => {
  await SecureStore.deleteItemAsync(STORAGE_KEY);
};

export const getStoredSession = async (): Promise<SpotifySession | null> => {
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
