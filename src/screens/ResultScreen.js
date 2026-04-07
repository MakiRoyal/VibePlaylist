import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Animated,
  Linking,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { COLORS, MOOD_GRADIENTS, FONTS, SPACING, RADIUS } from '../constants/theme';
import { formatDuration, getRecommendations } from '../services/spotify';
import { enrichWithPreviews } from '../services/deezer';
import { savePlaylist } from '../services/history';
import { buildUserProfile } from '../services/userProfile';
import { getPersonalizedSuggestions } from '../services/gemini';
import {
  SPOTIFY_SCOPES,
  exchangeCodeForToken,
  getCurrentUser,
  createPlaylist,
  addTracksToPlaylist,
} from '../services/spotifyPlaylist';

WebBrowser.maybeCompleteAuthSession();

const discovery = {
  authorizationEndpoint: 'https://accounts.spotify.com/authorize',
  tokenEndpoint: 'https://accounts.spotify.com/api/token',
};

function TrackItem({ track, index, onPress, onSpotifyPress, isPlaying, progress }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 300, delay: index * 40, useNativeDriver: true }).start();
  }, []);

  const hasPreview = !!track.previewUrl;
  const hasSpotify = !!(track.id || track.spotifyUrl);

  return (
    <Animated.View style={{ opacity: anim }}>
      <TouchableOpacity
        style={[styles.trackItem, isPlaying && styles.trackItemPlaying]}
        onPress={() => onPress(track)}
        activeOpacity={0.7}
      >
        {/* Index / playing indicator */}
        <View style={styles.trackIndexWrap}>
          {isPlaying ? (
            <View style={styles.playingDots}>
              <View style={[styles.playingBar, styles.playingBar1]} />
              <View style={[styles.playingBar, styles.playingBar2]} />
              <View style={[styles.playingBar, styles.playingBar3]} />
            </View>
          ) : (
            <Text style={[styles.trackIndex, !hasPreview && styles.trackIndexNoPreview]}>
              {hasPreview ? '▶' : index + 1}
            </Text>
          )}
        </View>

        {/* Cover */}
        {track.coverSmall || track.cover ? (
          <Image source={{ uri: track.coverSmall ?? track.cover }} style={styles.trackCover} />
        ) : (
          <View style={[styles.trackCover, styles.trackCoverPlaceholder]}>
            <Text style={{ fontSize: 16, color: COLORS.textMuted }}>♫</Text>
          </View>
        )}

        {/* Info */}
        <View style={styles.trackInfo}>
          <Text style={[styles.trackName, isPlaying && { color: COLORS.primary }]} numberOfLines={1}>
            {track.name}
          </Text>
          <Text style={styles.trackArtist} numberOfLines={1}>{track.artist}</Text>
          {isPlaying && (
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
          )}
        </View>

        {/* Right actions */}
        <View style={styles.trackRight}>
          {!isPlaying && <Text style={styles.trackDuration}>{formatDuration(track.duration)}</Text>}
          {hasSpotify && (
            <TouchableOpacity
              style={styles.spotifyLink}
              onPress={() => onSpotifyPress(track)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <Text style={styles.spotifyLinkText}>↗</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

function ForYouCompactItem({ track, onPress, onSpotifyPress, isPlaying }) {
  const hasPreview = !!track.previewUrl;
  const hasSpotify = !!(track.id || track.spotifyUrl);
  return (
    <TouchableOpacity
      style={[styles.forYouItem, isPlaying && styles.trackItemPlaying]}
      onPress={() => onPress(track)}
      activeOpacity={0.7}
    >
      {track.coverSmall ?? track.cover ? (
        <Image source={{ uri: track.coverSmall ?? track.cover }} style={styles.forYouCover} />
      ) : (
        <View style={[styles.forYouCover, styles.trackCoverPlaceholder]}>
          <Text style={{ fontSize: 12, color: COLORS.textMuted }}>♫</Text>
        </View>
      )}
      <View style={styles.forYouInfo}>
        <Text style={[styles.forYouName, isPlaying && { color: COLORS.primary }]} numberOfLines={1}>
          {track.name}
        </Text>
        <Text style={styles.forYouArtist} numberOfLines={1}>{track.artist}</Text>
      </View>
      <View style={styles.forYouActions}>
        {isPlaying ? (
          <View style={styles.playingDots}>
            <View style={[styles.playingBar, styles.playingBar1]} />
            <View style={[styles.playingBar, styles.playingBar2]} />
            <View style={[styles.playingBar, styles.playingBar3]} />
          </View>
        ) : (
          hasPreview && <Text style={styles.forYouPlayIcon}>▶</Text>
        )}
        {hasSpotify && (
          <TouchableOpacity
            onPress={() => onSpotifyPress(track)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.spotifyLinkText}>↗</Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function ResultScreen({ navigation, route }) {
  const { moodText, moodAnalysis, tracks } = route.params ?? {};
  const [isCreating, setIsCreating] = useState(false);
  const [createdPlaylistUrl, setCreatedPlaylistUrl] = useState(null);
  const [playlistState, setPlaylistState] = useState(null);
  const [playingId, setPlayingId] = useState(null);
  const [playProgress, setPlayProgress] = useState({});
  const [forYouExpanded, setForYouExpanded] = useState(false);
  const [forYouTracks, setForYouTracks] = useState(null); // null = pas encore chargé
  const [forYouLoading, setForYouLoading] = useState(false);
  const [forYouReason, setForYouReason] = useState('');
  const [userProfile, setUserProfile] = useState(null);
  const forYouChevronAnim = useRef(new Animated.Value(0)).current;
  const playingIdRef = useRef(null);
  const pendingPlayRef = useRef(false);
  const codeUsed = useRef(false);

  // Player permanent — on change la source via player.replace()
  const player = useAudioPlayer(null, 250);
  const audioStatus = useAudioPlayerStatus(player);

  // iOS : autoriser la lecture même en mode silencieux
  useEffect(() => {
    setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => {});
  }, []);

  const clientId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID;
  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'vibeplaylist', native: 'vibeplaylist://' });

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    { clientId, scopes: SPOTIFY_SCOPES, usePKCE: true, redirectUri, extraParams: { show_dialog: 'true' } },
    discovery
  );

  // Save to history on mount
  useEffect(() => {
    if (moodText && tracks?.length) {
      savePlaylist({ moodText, moodAnalysis, tracks });
    }
  }, []);

  // Charge le profil utilisateur (basé sur l'historique)
  useEffect(() => {
    buildUserProfile().then(setUserProfile).catch(() => {});
  }, []);

  const handleForYouExpand = async () => {
    const expanding = !forYouExpanded;
    setForYouExpanded(expanding);
    Animated.timing(forYouChevronAnim, {
      toValue: expanding ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();

    // Charge les suggestions la première fois seulement
    if (expanding && forYouTracks === null && userProfile && !forYouLoading) {
      setForYouLoading(true);
      try {
        const geminiApiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
        const spotifyClientId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID;
        const spotifyClientSecret = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_SECRET;

        const { suggestedTracks, reason } = await getPersonalizedSuggestions(
          userProfile,
          moodText ?? '',
          geminiApiKey
        );

        const fetched = await getRecommendations(
          { suggestedTracks, audioFeatures: moodAnalysis?.audioFeatures ?? {} },
          spotifyClientId,
          spotifyClientSecret
        );
        const withPreviews = await enrichWithPreviews(fetched);
        setForYouReason(reason ?? '');
        setForYouTracks(withPreviews.slice(0, 5));
      } catch (e) {
        console.log('[ForYou] Error:', e.message);
        setForYouTracks([]);
      } finally {
        setForYouLoading(false);
      }
    }
  };

  // Sync progress, auto-play on load, detect end of track
  useEffect(() => {
    if (!audioStatus) return;
    // Déclenche la lecture dès que la source est prête
    if (pendingPlayRef.current && audioStatus.playbackState === 'readyToPlay') {
      pendingPlayRef.current = false;
      player.play();
      return;
    }
    const id = playingIdRef.current;
    if (!id) return;
    const duration = audioStatus.duration ?? 0;
    const current = audioStatus.currentTime ?? 0;
    if (duration > 0) {
      setPlayProgress((prev) => ({ ...prev, [id]: current / duration }));
    }
    if (audioStatus.playbackState === 'ended') {
      playingIdRef.current = null;
      setPlayingId(null);
      setPlayProgress((prev) => ({ ...prev, [id]: 0 }));
    }
  }, [audioStatus]);

  useEffect(() => {
    console.log('[Spotify OAuth] Redirect URI:', redirectUri);
  }, [redirectUri]);

  useEffect(() => {
    if (response?.type === 'success' && !codeUsed.current) {
      codeUsed.current = true;
      handlePostAuth(response.params.code);
    } else if (response?.type === 'error') {
      Alert.alert('Connexion annulée', "L'authentification Spotify a échoué.");
    }
  }, [response]);

  const handlePreview = (track) => {
    if (!track.previewUrl) return;
    if (playingId === track.id) {
      player.pause();
      playingIdRef.current = null;
      setPlayingId(null);
      return;
    }
    // replace() charge la source ; pendingPlayRef déclenche play() dès readyToPlay
    pendingPlayRef.current = true;
    player.replace({ uri: track.previewUrl });
    playingIdRef.current = track.id;
    setPlayingId(track.id);
  };

  const handleShare = async () => {
    const playlistName = moodAnalysis?.emotion ? `Mood ${moodAnalysis.emotion}` : 'VibePlaylist';
    const trackList = (tracks ?? [])
      .map((t, i) => `${i + 1}. ${t.name} — ${t.artist}`)
      .join('\n');
    await Share.share({
      message: `🎵 ${playlistName} — VibePlaylist\n\n${trackList}`,
    });
  };

  const handlePostAuth = async (code) => {
    setIsCreating(true);
    try {
      const token = await exchangeCodeForToken(code, request.codeVerifier, redirectUri, clientId);
      const user = await getCurrentUser(token);
      const playlistName = moodAnalysis?.emotion ? `${moodAnalysis.emotion} — VibePlaylist` : 'VibePlaylist';
      const playlist = await createPlaylist(token, user.id, playlistName, moodAnalysis?.description ?? '');
      const uris = tracks.filter((t) => t.id).map((t) => `spotify:track:${t.id}`);
      let tracksAdded = false;
      try {
        await addTracksToPlaylist(token, playlist.id, uris);
        tracksAdded = true;
      } catch {
        console.log('[SpotifyPlaylist] Could not add tracks (dev mode restriction)');
      }
      const playlistUrl = playlist.external_urls?.spotify ?? playlist.uri;
      setCreatedPlaylistUrl(playlistUrl);
      setPlaylistState(tracksAdded ? 'success' : 'partial');
    } catch (err) {
      Alert.alert('Erreur', err.message || 'Impossible de créer la playlist.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenPlaylist = () => createdPlaylistUrl && Linking.openURL(createdPlaylistUrl);

  const handleCreatePlaylist = () => {
    if (createdPlaylistUrl) { handleOpenPlaylist(); return; }
    codeUsed.current = false;
    promptAsync();
  };

  const handleTrackPress = (track) => {
    if (track.previewUrl) {
      handlePreview(track);
    }
    // Pas de preview → ne rien faire (↗ est là pour ouvrir Spotify)
  };

  const handleTrackSpotify = async (track) => {
    const deepLink = `spotify:track:${track.id}`;
    const webUrl = track.spotifyUrl;
    try {
      if (track.id) {
        const canOpen = await Linking.canOpenURL(deepLink);
        await Linking.openURL(canOpen ? deepLink : webUrl);
      } else if (webUrl) {
        await Linking.openURL(webUrl);
      }
    } catch {
      Alert.alert('Erreur', "Impossible d'ouvrir Spotify.");
    }
  };

  const emotion = moodAnalysis?.emotionEn ?? 'default';
  const moodColor = MOOD_GRADIENTS[emotion]?.[0] ?? COLORS.primary;
  const coverImage = tracks?.[0]?.cover ?? null;

  const ForYouSection = () => {
    const chevronRotate = forYouChevronAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '90deg'],
    });
    return (
      <View style={styles.forYouContainer}>
        <TouchableOpacity style={styles.forYouHeader} onPress={handleForYouExpand} activeOpacity={0.8}>
          <View style={styles.forYouHeaderLeft}>
            <Text style={styles.forYouTitle}>Des titres qui pourraient vous intéresser</Text>
            {forYouReason && forYouExpanded ? (
              <Text style={styles.forYouSubtitle} numberOfLines={2}>{forYouReason}</Text>
            ) : null}
          </View>
          <Animated.Text style={[styles.forYouChevron, { transform: [{ rotate: chevronRotate }] }]}>
            ›
          </Animated.Text>
        </TouchableOpacity>

        {forYouExpanded && (
          <View style={styles.forYouBody}>
            {forYouLoading ? (
              <Text style={styles.forYouLoading}>Chargement des suggestions…</Text>
            ) : forYouTracks?.length === 0 ? (
              <Text style={styles.forYouLoading}>Aucune suggestion trouvée.</Text>
            ) : (
              forYouTracks?.map((track) => (
                <ForYouCompactItem
                  key={track.id}
                  track={track}
                  onPress={handleTrackPress}
                  onSpotifyPress={handleTrackSpotify}
                  isPlaying={playingId === track.id}
                />
              ))
            )}
          </View>
        )}
      </View>
    );
  };

  const ListHeader = () => (
    <View style={styles.header}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.navigate('Home')} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Retour</Text>
        </TouchableOpacity>
        <View style={styles.topBarActions}>
          <TouchableOpacity onPress={handleShare} style={styles.iconBtn}>
            <Text style={styles.iconBtnText}>↑</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('Home', { preFillText: moodText })}
            style={styles.iconBtn}
          >
            <Text style={styles.iconBtnText}>↺</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.coverSection}>
        {coverImage ? (
          <Image source={{ uri: coverImage }} style={styles.playlistCover} />
        ) : (
          <View style={[styles.playlistCover, styles.playlistCoverPlaceholder]}>
            <Text style={styles.coverPlaceholderText}>♫</Text>
          </View>
        )}
      </View>

      <View style={styles.playlistInfo}>
        <Text style={styles.playlistLabel}>PLAYLIST</Text>
        <Text style={styles.playlistTitle}>
          {moodAnalysis?.emotion ? `Mood ${moodAnalysis.emotion}` : 'Ta Playlist'}
        </Text>
        {moodAnalysis?.description ? (
          <Text style={styles.playlistDescription} numberOfLines={2}>{moodAnalysis.description}</Text>
        ) : null}
        <Text style={styles.playlistMeta}>VibePlaylist · {tracks?.length ?? 0} titres</Text>
      </View>

      <View style={[styles.moodTag, { backgroundColor: `${moodColor}20`, borderColor: `${moodColor}40` }]}>
        <View style={[styles.moodDot, { backgroundColor: moodColor }]} />
        <Text style={[styles.moodTagText, { color: moodColor }]}>{moodAnalysis?.emotionEn ?? 'mood'}</Text>
      </View>

      {playlistState === 'success' && (
        <TouchableOpacity style={styles.bannerSuccess} onPress={handleOpenPlaylist} activeOpacity={0.8}>
          <Text style={styles.bannerSuccessText}>✓ Playlist créée avec tous les titres</Text>
          <Text style={styles.bannerLink}>Ouvrir →</Text>
        </TouchableOpacity>
      )}
      {playlistState === 'partial' && (
        <View style={styles.bannerPartial}>
          <Text style={styles.bannerPartialTitle}>Playlist créée dans Spotify</Text>
          <Text style={styles.bannerPartialSub}>Les titres n'ont pas pu être ajoutés automatiquement.{'\n'}Appuie sur ▶ pour écouter chaque titre.</Text>
          <TouchableOpacity onPress={handleOpenPlaylist} style={styles.bannerOpenBtn} activeOpacity={0.7}>
            <Text style={styles.bannerOpenBtnText}>Ouvrir la playlist</Text>
          </TouchableOpacity>
        </View>
      )}

      {playlistState !== 'success' && (
        <TouchableOpacity
          style={[styles.createBtn, (isCreating || !request) && styles.createBtnDisabled]}
          onPress={handleCreatePlaylist}
          activeOpacity={0.85}
          disabled={isCreating || !request}
        >
          <Text style={styles.createBtnText}>
            {isCreating ? 'Création en cours...' : playlistState === 'partial' ? '↺ Réessayer l\'ajout' : '+ Sauvegarder sur Spotify'}
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.tracksHeader}>
        <Text style={styles.tracksHeaderIndex}>#</Text>
        <Text style={styles.tracksHeaderTitle}>Titre</Text>
        <Text style={styles.tracksHeaderRight}>▶ ↗</Text>
      </View>
      <View style={styles.separator} />
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <FlatList
          data={tracks}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <TrackItem
              track={item}
              index={index}
              onPress={handleTrackPress}
              onSpotifyPress={handleTrackSpotify}
              isPlaying={playingId === item.id}
              progress={playProgress[item.id] ?? 0}
            />
          )}
          ListHeaderComponent={<ListHeader />}
          ListFooterComponent={userProfile ? <ForYouSection /> : null}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  safeArea: { flex: 1 },
  list: { paddingBottom: SPACING.xxl },
  header: { paddingHorizontal: SPACING.md, paddingTop: SPACING.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
  backBtn: { paddingVertical: SPACING.sm },
  backBtnText: { color: COLORS.textSecondary, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.medium },
  topBarActions: { flexDirection: 'row', gap: SPACING.sm },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  iconBtnText: { color: COLORS.text, fontSize: 16, fontWeight: FONTS.weights.bold },
  coverSection: { alignItems: 'center', marginBottom: SPACING.lg },
  playlistCover: { width: 200, height: 200, borderRadius: RADIUS.sm },
  playlistCoverPlaceholder: { backgroundColor: COLORS.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  coverPlaceholderText: { fontSize: 64, color: COLORS.textMuted },
  playlistInfo: { marginBottom: SPACING.md },
  playlistLabel: { fontSize: FONTS.sizes.xs, fontWeight: FONTS.weights.bold, color: COLORS.textSecondary, letterSpacing: 1.5, marginBottom: SPACING.xs },
  playlistTitle: { fontSize: FONTS.sizes.xxl, fontWeight: FONTS.weights.extrabold, color: COLORS.text, marginBottom: SPACING.xs },
  playlistDescription: { fontSize: FONTS.sizes.sm, color: COLORS.textSecondary, lineHeight: 20, marginBottom: SPACING.xs },
  playlistMeta: { fontSize: FONTS.sizes.xs, color: COLORS.textMuted },
  moodTag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: RADIUS.full, borderWidth: 1, paddingVertical: 4, paddingHorizontal: SPACING.sm, marginBottom: SPACING.lg, gap: 6 },
  moodDot: { width: 6, height: 6, borderRadius: 3 },
  moodTagText: { fontSize: FONTS.sizes.xs, fontWeight: FONTS.weights.semibold, textTransform: 'capitalize' },
  bannerSuccess: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: `${COLORS.primary}20`, borderWidth: 1, borderColor: `${COLORS.primary}40`, borderRadius: RADIUS.md, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md, marginBottom: SPACING.md },
  bannerSuccessText: { color: COLORS.primary, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.semibold, flex: 1 },
  bannerLink: { color: COLORS.primary, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.bold, marginLeft: SPACING.sm },
  bannerPartial: { backgroundColor: COLORS.surfaceLight, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md, gap: 6 },
  bannerPartialTitle: { color: COLORS.text, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.semibold },
  bannerPartialSub: { color: COLORS.textSecondary, fontSize: FONTS.sizes.xs, lineHeight: 18 },
  bannerOpenBtn: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 6, paddingHorizontal: SPACING.md, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.border },
  bannerOpenBtnText: { color: COLORS.textSecondary, fontSize: FONTS.sizes.xs, fontWeight: FONTS.weights.medium },
  createBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.full, paddingVertical: 14, alignItems: 'center', marginBottom: SPACING.lg },
  createBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  createBtnText: { color: COLORS.black, fontSize: FONTS.sizes.md, fontWeight: FONTS.weights.bold },
  tracksHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.sm, paddingBottom: SPACING.sm },
  tracksHeaderIndex: { width: 32, color: COLORS.textMuted, fontSize: FONTS.sizes.sm, textAlign: 'center' },
  tracksHeaderTitle: { flex: 1, color: COLORS.textMuted, fontSize: FONTS.sizes.sm, marginLeft: SPACING.sm + 44 },
  tracksHeaderRight: { color: COLORS.textMuted, fontSize: FONTS.sizes.xs },
  separator: { height: 1, backgroundColor: COLORS.border, marginBottom: SPACING.xs },
  trackItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingVertical: 10 },
  trackItemPlaying: { backgroundColor: `${COLORS.primary}10` },
  trackIndexWrap: { width: 28, alignItems: 'center', marginRight: SPACING.sm },
  trackIndex: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
  trackIndexNoPreview: { color: COLORS.textMuted, fontSize: FONTS.sizes.sm },
  playingDots: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 16 },
  playingBar: { width: 3, borderRadius: 2, backgroundColor: COLORS.primary },
  playingBar1: { height: 10 },
  playingBar2: { height: 16 },
  playingBar3: { height: 7 },
  trackCover: { width: 44, height: 44, borderRadius: RADIUS.sm, marginRight: SPACING.sm },
  trackCoverPlaceholder: { backgroundColor: COLORS.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  trackInfo: { flex: 1, marginRight: SPACING.sm },
  trackName: { color: COLORS.text, fontSize: FONTS.sizes.md, fontWeight: FONTS.weights.medium, marginBottom: 2 },
  trackArtist: { color: COLORS.textSecondary, fontSize: FONTS.sizes.sm },
  progressBar: { height: 2, backgroundColor: COLORS.surfaceLight, borderRadius: 1, marginTop: 6, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: COLORS.primary, borderRadius: 1 },
  trackRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trackDuration: { color: COLORS.textMuted, fontSize: FONTS.sizes.sm },
  previewBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  previewBtnActive: { backgroundColor: COLORS.primary },
  previewBtnText: { color: COLORS.black, fontSize: 10, fontWeight: FONTS.weights.bold, marginLeft: 1 },
  previewBtnTextActive: { marginLeft: 0 },
  spotifyLink: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  spotifyLinkText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: FONTS.weights.bold },
  // For You section
  forYouContainer: { marginHorizontal: SPACING.md, marginTop: SPACING.lg, marginBottom: SPACING.xl, borderRadius: RADIUS.md, backgroundColor: COLORS.surfaceLight, overflow: 'hidden' },
  forYouHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  forYouHeaderLeft: { flex: 1, marginRight: SPACING.sm },
  forYouTitle: { color: COLORS.text, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.bold },
  forYouSubtitle: { color: COLORS.textSecondary, fontSize: FONTS.sizes.xs, marginTop: 3, lineHeight: 16 },
  forYouChevron: { color: COLORS.textSecondary, fontSize: 22, fontWeight: FONTS.weights.bold },
  forYouBody: { borderTopWidth: 1, borderTopColor: COLORS.border },
  forYouLoading: { color: COLORS.textMuted, fontSize: FONTS.sizes.sm, textAlign: 'center', paddingVertical: SPACING.lg },
  forYouItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.md, paddingVertical: 9 },
  forYouCover: { width: 38, height: 38, borderRadius: RADIUS.xs, marginRight: SPACING.sm },
  forYouInfo: { flex: 1, marginRight: SPACING.sm },
  forYouName: { color: COLORS.text, fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.medium, marginBottom: 1 },
  forYouArtist: { color: COLORS.textSecondary, fontSize: FONTS.sizes.xs },
  forYouActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  forYouPlayIcon: { color: COLORS.primary, fontSize: 10, fontWeight: '700' },
});
