const SPOTIFY_API_URL = 'https://api.spotify.com/v1';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';

export const SPOTIFY_SCOPES = [
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-private',
];

/** Exchange PKCE auth code for access token (no client secret needed) */
export async function exchangeCodeForToken(code, codeVerifier, redirectUri, clientId) {
  console.log('[SpotifyAuth] Exchanging code, redirectUri:', redirectUri);
  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: codeVerifier,
    }).toString(),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.log('[SpotifyAuth] Token error:', JSON.stringify(err));
    throw new Error(err?.error_description || `Token exchange error: ${response.status}`);
  }

  const data = await response.json();
  console.log('[SpotifyAuth] Token OK, scopes:', data.scope);
  return data.access_token;
}

/** Get current user's Spotify ID */
export async function getCurrentUser(token) {
  console.log('[SpotifyAuth] Getting user profile...');
  const response = await fetch(`${SPOTIFY_API_URL}/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.log('[SpotifyAuth] User error:', JSON.stringify(err));
    throw new Error('Impossible de récupérer le profil Spotify.');
  }
  const data = await response.json();
  console.log('[SpotifyAuth] User ID:', data.id);
  return data;
}

/** Create a new playlist for the current user */
export async function createPlaylist(token, userId, name, description) {
  console.log('[SpotifyPlaylist] Creating playlist for user:', userId);
  const response = await fetch(`${SPOTIFY_API_URL}/me/playlists`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, description, public: false }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.log('[SpotifyPlaylist] Create error:', JSON.stringify(err));
    throw new Error('Impossible de créer la playlist.');
  }
  const data = await response.json();
  console.log('[SpotifyPlaylist] Created:', data.id);
  return data;
}

/** Add tracks to a playlist (max 100 per call) */
export async function addTracksToPlaylist(token, playlistId, uris) {
  console.log('[SpotifyPlaylist] Adding', uris.length, 'tracks to playlist:', playlistId);
  const response = await fetch(`${SPOTIFY_API_URL}/playlists/${playlistId}/tracks`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uris }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.log('[SpotifyPlaylist] Add tracks error:', JSON.stringify(err));
    throw new Error("Impossible d'ajouter les titres.");
  }
  console.log('[SpotifyPlaylist] Tracks added OK');
  return response.json();
}
