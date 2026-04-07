const DEEZER_API = 'https://api.deezer.com';

/**
 * Cherche un aperçu 30s sur Deezer pour un titre + artiste donnés.
 * L'API Deezer est publique, aucune clé requise.
 * Retourne l'URL MP3 du preview ou null si introuvable.
 */
export async function getDeezerPreview(trackName, artistName) {
  try {
    const query = encodeURIComponent(`artist:"${artistName}" track:"${trackName}"`);
    const res = await fetch(`${DEEZER_API}/search?q=${query}&limit=5`);
    if (!res.ok) return null;

    const data = await res.json();
    const results = data?.data ?? [];
    if (!results.length) return null;

    // Cherche la correspondance la plus proche sur le nom d'artiste
    const artistLower = artistName.toLowerCase();
    const match =
      results.find((r) =>
        r.artist?.name?.toLowerCase().includes(artistLower.split(' ')[0].toLowerCase())
      ) ?? results[0];

    const preview = match?.preview ?? null;
    console.log(`[Deezer] "${trackName}" → ${preview ? 'preview OK' : 'no preview'}`);
    return preview;
  } catch (e) {
    console.log(`[Deezer] Error for "${trackName}":`, e.message);
    return null;
  }
}

/**
 * Enrichit un tableau de tracks Spotify avec les previews Deezer.
 * Fait les requêtes en parallèle.
 */
export async function enrichWithPreviews(tracks) {
  const previews = await Promise.all(
    tracks.map((t) => getDeezerPreview(t.name, t.artist))
  );
  return tracks.map((t, i) => ({
    ...t,
    previewUrl: t.previewUrl ?? previews[i],
  }));
}
