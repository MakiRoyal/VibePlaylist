import { getHistory } from './history';

/**
 * Analyse l'historique local pour construire un profil de goûts.
 * Retourne null si pas assez de données (< 2 playlists).
 */
export async function buildUserProfile() {
  const history = await getHistory();
  if (history.length < 2) return null;

  const artistCounts = {};
  const genreCounts = {};

  history.forEach((entry) => {
    // Compte les artistes des tracks écoutées
    entry.tracks?.forEach((track) => {
      const artist = track.artist?.split(',')[0].trim();
      if (artist) artistCounts[artist] = (artistCounts[artist] || 0) + 1;
    });
    // Compte les genres des moods analysés
    entry.moodAnalysis?.genres?.forEach((genre) => {
      genreCounts[genre] = (genreCounts[genre] || 0) + 1;
    });
  });

  const topArtists = Object.entries(artistCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name]) => name);

  const topGenres = Object.entries(genreCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  if (!topArtists.length) return null;
  return { topArtists, topGenres };
}
