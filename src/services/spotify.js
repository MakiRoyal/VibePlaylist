const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_URL = 'https://api.spotify.com/v1';

/** Get a client-credentials OAuth token from Spotify */
async function getSpotifyToken(clientId, clientSecret) {
  const credentials = btoa(`${clientId}:${clientSecret}`);
  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error_description || `Spotify auth error: ${response.status}`);
  }

  const data = await response.json();
  return data.access_token;
}

/**
 * Génère une playlist selon le mood et les artistes détectés.
 * - Si artiste mentionné → recherche artiste + tri par audio features
 * - Sinon → recherche texte + tri par audio features
 */
export async function getRecommendations(
  { searchQuery = '', artists = [], suggestedTracks = [], audioFeatures = {} },
  clientId,
  clientSecret
) {
  const token = await getSpotifyToken(clientId, clientSecret);

  let tracks = [];

  const artistName = artists?.[0] ?? null;

  // Gemini a suggéré des titres précis au format "Titre - Artiste"
  if (suggestedTracks && suggestedTracks.length > 0) {
    console.log('[Spotify] Searching', suggestedTracks.length, 'suggested tracks');
    const results = await Promise.all(
      suggestedTracks.slice(0, 8).map(async (entry) => {
        try {
          // Parse "Track Title - Artist Name" format
          const dashIdx = entry.indexOf(' - ');
          let trackTitle, trackArtist;
          if (dashIdx !== -1) {
            trackTitle = entry.slice(0, dashIdx).trim();
            // Prend le premier artiste seulement (ignore les featuring)
            trackArtist = entry.slice(dashIdx + 3).split(',')[0].trim();
          } else {
            trackTitle = entry.trim();
            trackArtist = artistName;
          }

          const query = trackArtist
            ? `artist:"${trackArtist}" track:"${trackTitle}"`
            : `track:"${trackTitle}"`;
          console.log('[Spotify] Query:', query);
          const res = await searchTracks({ query }, token);

          // Vérifie que le résultat correspond bien à l'artiste original
          if (res[0] && trackArtist) {
            const foundArtist = res[0].artist.toLowerCase();
            const expectedArtist = trackArtist.toLowerCase();
            if (!foundArtist.includes(expectedArtist) && !expectedArtist.includes(foundArtist.split(',')[0])) {
              // Essai sans guillemets si pas de correspondance exacte
              const fallbackQuery = `${trackArtist} ${trackTitle}`;
              const fallback = await searchTracks({ query: fallbackQuery }, token);
              const match = fallback.find((t) =>
                t.artist.toLowerCase().includes(expectedArtist.split(' ')[0].toLowerCase())
              );
              return match ?? res[0];
            }
          }
          return res[0] ?? null;
        } catch {
          return null;
        }
      })
    );
    tracks = results.filter(Boolean);
    console.log('[Spotify] Suggested tracks found:', tracks.length);
  }

  // Fallback si suggestions insuffisantes
  if (tracks.length < 5) {
    try {
      const fallback = await searchTracks({ query: searchQuery }, token);
      const extra = artistName
        ? fallback.filter((t) => t.artist.toLowerCase().includes(artistName.toLowerCase()))
        : fallback;
      tracks = [...tracks, ...extra];
    } catch (e) {
      console.log('[Spotify] Fallback failed:', e.message);
    }
  }

  // Normalise un titre : supprime feat./ft., remix, remaster, live, version, parenthèses
  const normalizeTitle = (s) =>
    s
      .toLowerCase()
      .replace(/\s*[\(\[](feat|ft|with|prod|bonus|remaster|remastered|live|remix|version|radio edit|edit)[^\)\]]*[\)\]]/gi, '')
      .replace(/\s*-\s*(feat|ft|remaster|remastered|live|remix|radio edit)[^-]*/gi, '')
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  // Déduplique par ID, par nom exact et par nom normalisé (évite feat./remix duplicates)
  const seenIds = new Set();
  const seenNames = new Set();
  const deduped = tracks.filter((t) => {
    const artistKey = t.artist.toLowerCase().split(',')[0].trim();
    const exactKey = `${t.name.toLowerCase()}|${artistKey}`;
    const normKey = `${normalizeTitle(t.name)}|${artistKey}`;
    if (seenIds.has(t.id) || seenNames.has(exactKey) || seenNames.has(normKey)) return false;
    seenIds.add(t.id);
    seenNames.add(exactKey);
    seenNames.add(normKey);
    return true;
  });

  // Trie par proximité avec les audio features du mood demandé
  const scored = await scoreByAudioFeatures(deduped, audioFeatures, token);
  console.log('[Spotify] Final tracks:', scored.length);
  return scored.slice(0, 10);
}

/**
 * Récupère les audio features de chaque track et trie par proximité avec le mood.
 * Si l'API échoue, retourne les tracks triées par popularité.
 */
async function scoreByAudioFeatures(tracks, audioFeatures, token) {
  if (!tracks.length) return tracks;
  const { valence, energy } = audioFeatures;
  if (valence === undefined && energy === undefined) {
    return tracks.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  }

  try {
    const ids = tracks.map((t) => t.id).join(',');
    const res = await fetch(`${SPOTIFY_API_URL}/audio-features?ids=${ids}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('audio-features failed');

    const data = await res.json();
    const features = data?.audio_features ?? [];

    return tracks
      .map((track, i) => {
        const f = features[i];
        if (!f) return { track, score: track.popularity ?? 0 };
        // Distance euclidienne aux features cibles (plus petit = meilleur)
        const dValence = valence !== undefined ? Math.abs(f.valence - valence) : 0;
        const dEnergy = energy !== undefined ? Math.abs(f.energy - energy) : 0;
        const distance = dValence + dEnergy;
        // Score combiné : proximité mood (70%) + popularité (30%)
        const score = (1 - distance) * 0.7 + ((track.popularity ?? 0) / 100) * 0.3;
        return { track, score };
      })
      .sort((a, b) => b.score - a.score)
      .map(({ track }) => track);
  } catch {
    // Fallback : tri par popularité
    return tracks.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  }
}

async function searchTracks({ query }, token) {
  const encodedQuery = encodeURIComponent(query || 'mood music');
  const url = `${SPOTIFY_API_URL}/search?q=${encodedQuery}&type=track&market=FR`;
  console.log('[Spotify] Search URL:', url);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Spotify search error: ${response.status}`);
  }

  const data = await response.json();
  return (data?.tracks?.items ?? []).map(formatTrack);
}

function formatTrack(track) {
  return {
    id: track.id,
    name: track.name,
    artist: track.artists.map((a) => a.name).join(', '),
    album: track.album.name,
    cover: track.album.images?.[0]?.url ?? null,
    coverSmall: track.album.images?.[2]?.url ?? null,
    previewUrl: track.preview_url,
    spotifyUrl: track.external_urls?.spotify ?? null,
    duration: track.duration_ms,
    popularity: track.popularity,
  };
}

/** Format milliseconds to mm:ss */
export function formatDuration(ms) {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
