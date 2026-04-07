import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, MOOD_GRADIENTS, FONTS, SPACING, RADIUS } from '../constants/theme';
import { formatDuration } from '../services/spotify';

export default function PlayerScreen({ navigation, route }) {
  const { track, moodAnalysis } = route.params ?? {};
  const coverAnim = useRef(new Animated.Value(0)).current;
  const [isOpeningSpotify, setIsOpeningSpotify] = useState(false);

  const emotion = moodAnalysis?.emotionEn ?? 'default';
  const moodColor = MOOD_GRADIENTS[emotion]?.[0] ?? COLORS.primary;

  useEffect(() => {
    Animated.spring(coverAnim, {
      toValue: 1,
      tension: 60,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, []);

  const coverScale = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1],
  });

  const handleOpenSpotify = async () => {
    if (!track?.spotifyUrl) {
      Alert.alert('Non disponible', 'Aucun lien Spotify pour ce titre.');
      return;
    }
    setIsOpeningSpotify(true);
    try {
      const spotifyAppUrl = `spotify:track:${track.id}`;
      const canOpenApp = await Linking.canOpenURL(spotifyAppUrl);
      if (canOpenApp) {
        await Linking.openURL(spotifyAppUrl);
      } else {
        await Linking.openURL(track.spotifyUrl);
      }
    } catch {
      Alert.alert('Erreur', "Impossible d'ouvrir Spotify.");
    } finally {
      setIsOpeningSpotify(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Blurred cover background */}
      {track?.cover ? (
        <Image
          source={{ uri: track.cover }}
          style={styles.bgImage}
          blurRadius={80}
        />
      ) : null}
      <View style={styles.overlay} />

      <SafeAreaView style={styles.safeArea}>
        {/* Nav bar */}
        <View style={styles.navBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.navBtn}>
            <Text style={styles.chevron}>∨</Text>
          </TouchableOpacity>
          <View style={styles.navCenter}>
            <Text style={styles.navLabel}>EN LECTURE</Text>
            <Text style={styles.navAlbum} numberOfLines={1}>{track?.album ?? ''}</Text>
          </View>
          <View style={styles.navBtn} />
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Cover art */}
          <Animated.View style={[styles.coverWrapper, { transform: [{ scale: coverScale }] }]}>
            {track?.cover ? (
              <Image source={{ uri: track.cover }} style={styles.cover} />
            ) : (
              <View style={[styles.cover, styles.coverPlaceholder]}>
                <Text style={styles.coverPlaceholderText}>♫</Text>
              </View>
            )}
          </Animated.View>

          {/* Track info + like row */}
          <View style={styles.trackRow}>
            <View style={styles.trackInfo}>
              <Text style={styles.trackName} numberOfLines={1}>{track?.name ?? 'Titre inconnu'}</Text>
              <Text style={styles.trackArtist} numberOfLines={1}>{track?.artist ?? 'Artiste inconnu'}</Text>
            </View>
            <View style={[styles.heartBtn, { borderColor: moodColor }]}>
              <Text style={[styles.heartIcon, { color: moodColor }]}>♥</Text>
            </View>
          </View>

          {/* Static progress bar */}
          <View style={styles.progressSection}>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { backgroundColor: COLORS.text }]} />
              <View style={[styles.progressThumb, { backgroundColor: COLORS.text }]} />
            </View>
            <View style={styles.progressTimes}>
              <Text style={styles.progressTime}>0:00</Text>
              <Text style={styles.progressTime}>{formatDuration(track?.duration ?? 0)}</Text>
            </View>
          </View>

          {/* Controls */}
          <View style={styles.controls}>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={styles.controlIcon}>⇄</Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={styles.controlIconLg}>⏮</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.playBtn}
              onPress={handleOpenSpotify}
              activeOpacity={0.85}
              disabled={isOpeningSpotify}
            >
              <Text style={styles.playBtnIcon}>
                {isOpeningSpotify ? '⏳' : '▶'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={styles.controlIconLg}>⏭</Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.7}>
              <Text style={styles.controlIcon}>↻</Text>
            </TouchableOpacity>
          </View>

          {/* Open in Spotify text */}
          <TouchableOpacity onPress={handleOpenSpotify} activeOpacity={0.7}>
            <Text style={styles.openSpotifyHint}>
              {isOpeningSpotify ? 'Ouverture...' : 'Écouter sur Spotify'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.35,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  safeArea: { flex: 1 },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  navBtn: {
    width: 40,
    alignItems: 'center',
  },
  chevron: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: FONTS.weights.bold,
  },
  navCenter: {
    alignItems: 'center',
    flex: 1,
  },
  navLabel: {
    color: COLORS.textSecondary,
    fontSize: FONTS.sizes.xs,
    fontWeight: FONTS.weights.bold,
    letterSpacing: 1.5,
  },
  navAlbum: {
    color: COLORS.text,
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.semibold,
    marginTop: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.lg,
    justifyContent: 'space-between',
  },
  coverWrapper: {
    alignItems: 'center',
    marginTop: SPACING.md,
    marginBottom: SPACING.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 16,
  },
  cover: {
    width: 280,
    height: 280,
    borderRadius: RADIUS.sm,
    alignSelf: 'center',
  },
  coverPlaceholder: {
    backgroundColor: COLORS.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverPlaceholderText: {
    fontSize: 80,
    color: COLORS.textMuted,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  trackInfo: {
    flex: 1,
  },
  trackName: {
    fontSize: FONTS.sizes.xl,
    fontWeight: FONTS.weights.bold,
    color: COLORS.text,
    marginBottom: 4,
  },
  trackArtist: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    fontWeight: FONTS.weights.medium,
  },
  heartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartIcon: {
    fontSize: 16,
  },
  progressSection: {
    marginBottom: SPACING.lg,
  },
  progressBar: {
    height: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 2,
    marginBottom: SPACING.xs,
    position: 'relative',
  },
  progressFill: {
    width: '0%',
    height: '100%',
    borderRadius: 2,
  },
  progressThumb: {
    position: 'absolute',
    left: -6,
    top: -4,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  progressTimes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressTime: {
    color: COLORS.textMuted,
    fontSize: FONTS.sizes.xs,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  controlIcon: {
    color: COLORS.textSecondary,
    fontSize: 20,
  },
  controlIconLg: {
    color: COLORS.text,
    fontSize: 28,
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnIcon: {
    fontSize: 28,
    color: COLORS.black,
    marginLeft: 4,
  },
  openSpotifyHint: {
    textAlign: 'center',
    color: COLORS.primary,
    fontSize: FONTS.sizes.sm,
    fontWeight: FONTS.weights.semibold,
    textDecorationLine: 'underline',
  },
});
