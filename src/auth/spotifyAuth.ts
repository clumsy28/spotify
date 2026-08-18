import * as AuthSession from "expo-auth-session";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";

import {
  SPOTIFY_AUTH_URL,
  SPOTIFY_SCOPES,
  SPOTIFY_TOKEN_URL,
} from "../services/spotify";
import type { SpotifySession } from "../types/spotify";

export const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? "";
export const REDIRECT_SCHEME =
  process.env.EXPO_PUBLIC_SPOTIFY_REDIRECT_SCHEME ?? "spotifystats";
export const REDIRECT_URI = AuthSession.makeRedirectUri({
  scheme: REDIRECT_SCHEME,
  path: "callback",
});

console.log("SPOTIFY REDIRECT URI:", REDIRECT_URI);

export const generateRandomString = (length: number) => {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const generateCodeVerifier = () => generateRandomString(64);

export const generateCodeChallenge = async (codeVerifier: string) => {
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

type SpotifyLoginFailure = {
  errorMessage: string;
};

export const loginWithSpotify = async (): Promise<
  SpotifySession | SpotifyLoginFailure
> => {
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
    return { errorMessage: "Spotify login was canceled." };
  }

  const returnedUrl = new URL(authResult.url);
  const returnedCode = returnedUrl.searchParams.get("code");
  const returnedState = returnedUrl.searchParams.get("state");

  if (!returnedCode || returnedState !== state) {
    return {
      errorMessage: "Spotify login response could not be verified.",
    };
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

  return {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    tokenType: tokenData.token_type ?? "Bearer",
    scope: tokenData.scope ?? SPOTIFY_SCOPES,
  };
};
