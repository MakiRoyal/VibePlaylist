import { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { getColors, FONTS, SPACING, RADIUS, MOOD_GRADIENTS } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { analyzeMood } from '../services/gemini';
import { getRecommendations } from '../services/spotify';
import { enrichWithPreviews } from '../services/deezer';
import { getHistory, clearHistory } from '../services/history';

const { width: SW } = Dimensions.get('window');
const DRAWER_W = Math.round(SW * 0.78);

// ─── Suggestions dynamiques selon l'heure ────────────────────────────────────

function getTimeSuggestions() {
  const h = new Date().getHours();

  if (h >= 5 && h < 9) return {
    label: '🌅 Bon matin',
    items: [
      'Énergie douce pour bien commencer la journée',
      'Café et jazz du matin, introspectif',
      'Pop acoustique pour se réveiller en douceur',
      'Focus productif, lo-fi du matin',
    ],
  };
  if (h >= 9 && h < 12) return {
    label: '☀️ Matinée',
    items: [
      'Plein d\'énergie, indie pop motivant',
      'Soul funk pour une matinée dynamique',
      'Concentration deep work, ambiant',
      'Bonne humeur, pop feel-good',
    ],
  };
  if (h >= 12 && h < 14) return {
    label: '🌞 Midi',
    items: [
      'Déjeuner chill, jazz et bossa nova',
      'Pop ensoleillée pour la pause',
      'Afrobeat festif pour le repas',
      'Calme et positif, acoustic feel-good',
    ],
  };
  if (h >= 14 && h < 18) return {
    label: '🌤 Après-midi',
    items: [
      'Lo-fi pour rester concentré',
      'R&B smooth pour l\'après-midi',
      'Indie mélancolique, temps qui passe',
      'Motivant pour finir en beauté',
    ],
  };
  if (h >= 18 && h < 21) return {
    label: '🌇 Soirée',
    items: [
      'R&B romantique pour la soirée',
      'Soul chaud, apéro entre amis',
      'Pop électro pour se détendre',
      'Jazz intime pour une soirée douce',
    ],
  };
  if (h >= 21 && h < 24) return {
    label: '🌙 Nuit',
    items: [
      'Lo-fi nocturne, lumières de la ville',
      'R&B sensuel pour la nuit',
      'Mélancolique et introspectif après minuit',
      'Trap sombre, énergie nocturne',
    ],
  };
  return {
    label: '🌌 Nuit profonde',
    items: [
      'Ambiant pour ne pas dormir',
      'Lo-fi contemplatif, 3h du matin',
      'Mélancolique et doux, pensées nocturnes',
      'Électro minimal pour la nuit tardive',
    ],
  };
}

// ─── DrawerMenu ───────────────────────────────────────────────────────────────

function DrawerMenu({ isOpen, onClose, onVibes, isDark, onToggleTheme, C, insets }) {
  const translateX = useRef(new Animated.Value(DRAWER_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setVisible(true);
      Animated.parallel([
        Animated.timing(translateX, { toValue: 0, duration: 260, useNativeDriver: true }),
        Animated.timing(overlayOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateX, { toValue: DRAWER_W, duration: 200, useNativeDriver: true }),
        Animated.timing(overlayOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }
  }, [isOpen]);

  if (!visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? 'box-none' : 'none'}>
      {/* Dim overlay */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', opacity: overlayOpacity }]}
        pointerEvents={isOpen ? 'auto' : 'none'}
      >
        <TouchableOpacity style={{ flex: 1 }} onPress={onClose} activeOpacity={1} />
      </Animated.View>

      {/* Drawer panel */}
      <Animated.View
        style={[
          drawerStyles.panel,
          {
            backgroundColor: C.surface,
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateX }],
          },
        ]}
      >
        {/* Close */}
        <TouchableOpacity style={drawerStyles.closeBtn} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={[drawerStyles.closeBtnText, { color: C.textMuted }]}>✕</Text>
        </TouchableOpacity>

        {/* Title */}
        <Text style={[drawerStyles.drawerTitle, { color: C.text }]}>Menu</Text>

        <View style={[drawerStyles.divider, { backgroundColor: C.border }]} />

        {/* Vibes entry */}
        <TouchableOpacity
          style={[drawerStyles.menuItem, { backgroundColor: C.surfaceLight }]}
          onPress={() => { onClose(); onVibes(); }}
          activeOpacity={0.8}
        >
          <Text style={drawerStyles.menuItemIcon}>🫧</Text>
          <View style={{ flex: 1 }}>
            <Text style={[drawerStyles.menuItemTitle, { color: C.text }]}>Choisir des vibes</Text>
            <Text style={[drawerStyles.menuItemSub, { color: C.textSecondary }]}>R&B · Romantique · Lo-fi…</Text>
          </View>
          <Text style={[drawerStyles.menuItemArrow, { color: C.textMuted }]}>›</Text>
        </TouchableOpacity>

        {/* Spacer */}
        <View style={{ flex: 1 }} />

        {/* Dark / light toggle */}
        <View style={[drawerStyles.themeRow, { borderTopColor: C.border }]}>
          <Text style={[drawerStyles.themeLabel, { color: C.textSecondary }]}>
            {isDark ? 'Mode sombre' : 'Mode clair'}
          </Text>
          <TouchableOpacity
            onPress={onToggleTheme}
            activeOpacity={0.8}
            style={[drawerStyles.themeToggle, { backgroundColor: C.surfaceLight }]}
          >
            <Text style={drawerStyles.themeIcon}>{isDark ? '🌙' : '☀️'}</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

const drawerStyles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: DRAWER_W,
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 20,
  },
  closeBtn: { position: 'absolute', top: 16, right: 16, padding: 4, zIndex: 1 },
  closeBtnText: { fontSize: 18 },
  drawerTitle: { fontSize: FONTS.sizes.xl, fontWeight: FONTS.weights.extrabold, paddingHorizontal: SPACING.md, marginTop: 8, marginBottom: SPACING.md },
  divider: { height: 1, marginHorizontal: SPACING.md, marginBottom: SPACING.md },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  menuItemIcon: { fontSize: 26, marginRight: SPACING.sm },
  menuItemTitle: { fontSize: FONTS.sizes.md, fontWeight: FONTS.weights.bold },
  menuItemSub: { fontSize: FONTS.sizes.sm, marginTop: 2 },
  menuItemArrow: { fontSize: 22, marginLeft: SPACING.sm },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    gap: 10,
  },
  themeLabel: { fontSize: FONTS.sizes.sm, flex: 1 },
  themeToggle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  themeIcon: { fontSize: 22 },
});

// ─── HomeScreen ───────────────────────────────────────────────────────────────

export default function HomeScreen({ navigation, route }) {
  const { isDark, toggle } = useTheme();
  const C = getColors(isDark);
  const insets = useSafeAreaInsets();

  const preFillText = route.params?.preFillText;
  const [moodText, setMoodText] = useState(preFillText ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const buttonScale = useRef(new Animated.Value(1)).current;

  const timeSuggestions = getTimeSuggestions();

  useFocusEffect(
    useCallback(() => {
      getHistory().then(setHistory);
      if (preFillText) setMoodText(preFillText);
    }, [preFillText])
  );

  const handlePressIn = () => Animated.spring(buttonScale, { toValue: 0.97, useNativeDriver: true }).start();
  const handlePressOut = () => Animated.spring(buttonScale, { toValue: 1, friction: 4, useNativeDriver: true }).start();

  const handleGenerate = async () => {
    if (!moodText.trim() || moodText.trim().length < 5) {
      setError('Décris ton mood en quelques mots au moins...');
      return;
    }
    setError('');
    setIsLoading(true);
    navigation.navigate('Loading');
    try {
      const geminiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
      const spotifyId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID;
      const spotifySecret = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_SECRET;

      if (!geminiKey || !spotifyId || !spotifySecret) {
        throw new Error('Clés API manquantes. Vérifie ton fichier .env');
      }

      const moodAnalysis = await analyzeMood(moodText, geminiKey);
      const rawTracks = await getRecommendations(
        {
          artists: moodAnalysis.artists ?? [],
          suggestedTracks: moodAnalysis.suggestedTracks ?? [],
          searchQuery: moodAnalysis.searchQuery ?? '',
          audioFeatures: moodAnalysis.audioFeatures ?? {},
        },
        spotifyId,
        spotifySecret
      );
      const tracks = await enrichWithPreviews(rawTracks);
      navigation.replace('Result', { moodText, moodAnalysis, tracks });
    } catch (err) {
      navigation.goBack();
      setError(err.message || 'Une erreur est survenue.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestion = (text) => {
    setMoodText(text);
    setError('');
  };

  const handleHistoryItem = (entry) => {
    navigation.navigate('Result', {
      moodText: entry.moodText,
      moodAnalysis: entry.moodAnalysis,
      tracks: entry.tracks,
    });
  };

  const isReady = moodText.trim().length >= 5;

  return (
    <View style={[styles.container, { backgroundColor: C.background }]}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.appName, { color: C.text }]}>VibePlaylist</Text>
                <Text style={[styles.subtitle, { color: C.textSecondary }]}>Décris ton humeur ou ce que tu cherches</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDrawerOpen(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={[styles.menuBtn, { backgroundColor: C.surfaceLight }]}
              >
                <Text style={[styles.menuBtnText, { color: C.text }]}>☰</Text>
              </TouchableOpacity>
            </View>

            {/* Input */}
            <View style={styles.inputSection}>
              <Text style={[styles.label, { color: C.textSecondary }]}>Qu'est-ce que tu recherches ?</Text>
              <TextInput
                style={[styles.input, { backgroundColor: C.surfaceLight, color: C.text }]}
                multiline
                numberOfLines={4}
                placeholder={"Ex: Les titres romantiques de Bruno Mars\nOu: Nostalgique, un dimanche pluvieux..."}
                placeholderTextColor={C.textMuted}
                value={moodText}
                onChangeText={(t) => { setMoodText(t); if (error) setError(''); }}
                maxLength={300}
                textAlignVertical="top"
              />
              <Text style={[styles.charCount, { color: C.textMuted }]}>{moodText.length}/300</Text>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <TouchableOpacity
                  onPress={handleGenerate}
                  onPressIn={handlePressIn}
                  onPressOut={handlePressOut}
                  disabled={isLoading || !isReady}
                  activeOpacity={1}
                  style={[styles.generateBtn, !isReady && { backgroundColor: C.surfaceElevated }]}
                >
                  <Text style={[styles.generateBtnText, !isReady && { color: C.textMuted }]}>
                    Générer ma playlist
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            </View>

            {/* History */}
            {history.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: C.textSecondary }]}>Récemment générées</Text>
                  <TouchableOpacity onPress={() => clearHistory().then(() => setHistory([]))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={[styles.clearBtn, { color: C.textMuted }]}>Effacer</Text>
                  </TouchableOpacity>
                </View>
                {history.slice(0, 5).map((entry) => {
                  const color = MOOD_GRADIENTS[entry.moodAnalysis?.emotionEn]?.[0] ?? C.primary;
                  return (
                    <TouchableOpacity
                      key={entry.id}
                      style={[styles.historyRow, { borderBottomColor: C.border }]}
                      onPress={() => handleHistoryItem(entry)}
                      activeOpacity={0.6}
                    >
                      <View style={[styles.historyDot, { backgroundColor: color }]} />
                      <View style={styles.historyInfo}>
                        <Text style={[styles.historyMood, { color: C.text }]} numberOfLines={1}>{entry.moodText}</Text>
                        <Text style={[styles.historyMeta, { color: C.textMuted }]}>
                          {entry.moodAnalysis?.emotion ?? ''} · {entry.tracks?.length ?? 0} titres
                        </Text>
                      </View>
                      <Text style={[styles.historyArrow, { color: C.textMuted }]}>›</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Suggestions selon l'heure */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: C.textSecondary }]}>{timeSuggestions.label}</Text>
              {timeSuggestions.items.map((s, i) => (
                <TouchableOpacity
                  key={i}
                  style={[styles.suggestionRow, { borderBottomColor: C.border }]}
                  onPress={() => handleSuggestion(s)}
                  activeOpacity={0.6}
                >
                  <View style={[styles.suggestionDot, { backgroundColor: C.primary }]} />
                  <Text style={[styles.suggestionText, { color: C.textSecondary }]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Drawer */}
      <DrawerMenu
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onVibes={() => navigation.navigate('Bubble')}
        isDark={isDark}
        onToggleTheme={toggle}
        C={C}
        insets={insets}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  keyboardView: { flex: 1 },
  scroll: { paddingHorizontal: SPACING.md, paddingTop: SPACING.xl, paddingBottom: SPACING.xxl },
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: SPACING.xl },
  appName: { fontSize: FONTS.sizes.xxxl, fontWeight: FONTS.weights.extrabold, letterSpacing: -1 },
  subtitle: { fontSize: FONTS.sizes.md, marginTop: SPACING.xs },
  menuBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  menuBtnText: { fontSize: 18 },
  inputSection: { marginBottom: SPACING.xl },
  label: { fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.bold, textTransform: 'uppercase', letterSpacing: 1, marginBottom: SPACING.sm },
  input: { borderRadius: RADIUS.md, padding: SPACING.md, fontSize: FONTS.sizes.md, minHeight: 120, lineHeight: 24 },
  charCount: { fontSize: FONTS.sizes.xs, textAlign: 'right', marginTop: SPACING.xs, marginBottom: SPACING.md },
  errorText: { color: '#E91429', fontSize: FONTS.sizes.sm, marginBottom: SPACING.md },
  generateBtn: { backgroundColor: '#1DB954', borderRadius: RADIUS.full, paddingVertical: 14, alignItems: 'center' },
  generateBtnText: { color: '#000', fontSize: FONTS.sizes.md, fontWeight: FONTS.weights.bold, letterSpacing: 0.2 },
  section: { marginBottom: SPACING.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING.md },
  sectionTitle: { fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.bold, textTransform: 'uppercase', letterSpacing: 1, marginBottom: SPACING.md },
  clearBtn: { fontSize: FONTS.sizes.xs },
  historyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  historyDot: { width: 8, height: 8, borderRadius: 4, marginRight: SPACING.sm },
  historyInfo: { flex: 1 },
  historyMood: { fontSize: FONTS.sizes.sm, fontWeight: FONTS.weights.medium, marginBottom: 2 },
  historyMeta: { fontSize: FONTS.sizes.xs },
  historyArrow: { fontSize: 18, marginLeft: SPACING.sm },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  suggestionDot: { width: 4, height: 4, borderRadius: 2, marginRight: SPACING.sm },
  suggestionText: { fontSize: FONTS.sizes.md },
});
