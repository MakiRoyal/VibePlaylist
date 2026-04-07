import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, SPACING, RADIUS } from '../constants/theme';
import { analyzeMood } from '../services/gemini';
import { getRecommendations } from '../services/spotify';
import { enrichWithPreviews } from '../services/deezer';

const { width: SW, height: SH } = Dimensions.get('window');

// ─── Data ─────────────────────────────────────────────────────────────────────

// Taille calculée : le mot le plus long du label détermine le diamètre minimum.
// Formule : longestWordChars * 9 + 36, clampé entre 70 et 96.
function sizeFor(label) {
  const clean = label.replace(/\p{Emoji}/gu, '').trim();
  const longest = clean.split(/\s+/).reduce((max, w) => Math.max(max, w.length), 0);
  return Math.max(70, Math.min(96, longest * 9 + 36));
}

const GENRES = [
  { id: 'rnb',        label: 'R&B',         color: '#EC4899' },
  { id: 'rap',        label: 'Rap',          color: '#EF4444' },
  { id: 'pop',        label: 'Pop',          color: '#F59E0B' },
  { id: 'electro',    label: 'Électro',      color: '#06B6D4' },
  { id: 'lofi',       label: 'Lo-fi',        color: '#6366F1' },
  { id: 'kpop',       label: 'K-Pop',        color: '#F472B6' },
  { id: 'jpop',       label: 'J-Pop',        color: '#FB7185' },
  { id: 'jazz',       label: 'Jazz',         color: '#D97706' },
  { id: 'soul',       label: 'Soul',         color: '#F97316' },
  { id: 'indie',      label: 'Indie',        color: '#1DB954' },
  { id: 'afrobeat',   label: 'Afrobeat',     color: '#FB923C' },
  { id: 'trap',       label: 'Trap',         color: '#A78BFA' },
  { id: 'house',      label: 'House',        color: '#818CF8' },
  { id: 'rock',       label: 'Rock',         color: '#B45309' },
  { id: 'classique',  label: 'Classique',    color: '#D1D5DB' },
  { id: 'reggae',     label: 'Reggae',       color: '#84CC16' },
  { id: 'acoustic',   label: 'Acoustique',   color: '#A16207' },
  { id: 'bossa',      label: 'Bossa Nova',   color: '#059669' },
  { id: 'metal',      label: 'Metal',        color: '#6B7280' },
  { id: 'jrock',      label: 'J-Rock',       color: '#DC2626' },
  { id: 'reggaeton',  label: 'Reggaeton',    color: '#F59E0B' },
  { id: 'latina',     label: 'Latina',       color: '#EF4444' },
].map((b) => ({ ...b, size: sizeFor(b.label) }));

const MOODS = [
  { id: 'romantique',   label: 'Romantique',   color: '#BE185D' },
  { id: 'festif',       label: 'Festif',        color: '#FBBF24' },
  { id: 'melancolique', label: 'Mélancolique',  color: '#3B82F6' },
  { id: 'japanaise',    label: 'Japonaise',     color: '#F9A8D4' },
  { id: 'relaxant',     label: 'Relaxant',      color: '#10B981' },
  { id: 'motivant',     label: 'Motivant',      color: '#EF4444' },
  { id: 'nostalgique',  label: 'Nostalgique',   color: '#D97706' },
  { id: 'triste',       label: 'Triste',        color: '#4338CA' },
  { id: 'sport',        label: 'Sport',         color: '#B91C1C' },
  { id: 'concentre',    label: 'Concentré',     color: '#0891B2' },
  { id: 'nocturne',     label: 'Nocturne',      color: '#7C3AED' },
  { id: 'dansant',      label: 'Dansant',       color: '#EC4899' },
  { id: 'roadtrip',     label: 'Road Trip',     color: '#F97316' },
  { id: 'rupture',      label: 'Rupture',       color: '#6366F1' },
  { id: 'bonne_humeur', label: 'Bonne humeur',  color: '#EAB308' },
  { id: 'meditation',   label: 'Méditation',    color: '#14B8A6' },
  { id: 'plage',        label: 'Plage',         color: '#0EA5E9' },
].map((b) => ({ ...b, size: sizeFor(b.label) }));

// ─── Physics helpers ──────────────────────────────────────────────────────────

/** Place circles without overlap, returns array of { x, y, vx, vy } (center-based) */
function initPhysics(items, W, H) {
  const placed = [];
  for (let i = 0; i < items.length; i++) {
    const r = items[i].size / 2;
    let x, y, ok, tries = 0;
    do {
      ok = true;
      x = r + Math.random() * (W - items[i].size);
      y = r + Math.random() * (H - items[i].size);
      for (let j = 0; j < placed.length; j++) {
        const rj = items[j].size / 2;
        const dx = x - placed[j].x;
        const dy = y - placed[j].y;
        if (Math.sqrt(dx * dx + dy * dy) < r + rj + 4) {
          ok = false;
          break;
        }
      }
    } while (!ok && ++tries < 300);

    const angle = Math.random() * Math.PI * 2;
    placed.push({ x, y, vx: Math.cos(angle), vy: Math.sin(angle) }); // speed applied later
  }
  return placed;
}

function tickPhysics(bs, W, H, maxSpeed, minSpeed) {
  const n = bs.length;

  // Move
  for (let i = 0; i < n; i++) {
    bs[i].x += bs[i].vx;
    bs[i].y += bs[i].vy;
  }

  // Wall bounce (center-based)
  for (let i = 0; i < n; i++) {
    const r = bs[i].r;
    if (bs[i].x - r < 0)    { bs[i].x = r;     bs[i].vx =  Math.abs(bs[i].vx); }
    if (bs[i].x + r > W)    { bs[i].x = W - r;  bs[i].vx = -Math.abs(bs[i].vx); }
    if (bs[i].y - r < 0)    { bs[i].y = r;     bs[i].vy =  Math.abs(bs[i].vy); }
    if (bs[i].y + r > H)    { bs[i].y = H - r;  bs[i].vy = -Math.abs(bs[i].vy); }
  }

  // Circle-circle collisions (O(n²), fine for n ≤ 20)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = bs[j].x - bs[i].x;
      const dy = bs[j].y - bs[i].y;
      const distSq = dx * dx + dy * dy;
      const minDist = bs[i].r + bs[j].r;

      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;

        // Push apart so they no longer overlap
        const overlap = (minDist - dist) * 0.5;
        bs[i].x -= nx * overlap;
        bs[i].y -= ny * overlap;
        bs[j].x += nx * overlap;
        bs[j].y += ny * overlap;

        // 1D elastic collision along collision normal (equal mass)
        const relVx = bs[j].vx - bs[i].vx;
        const relVy = bs[j].vy - bs[i].vy;
        const dot = relVx * nx + relVy * ny;

        // Only resolve if circles are approaching each other
        if (dot < 0) {
          bs[i].vx += dot * nx;
          bs[i].vy += dot * ny;
          bs[j].vx -= dot * nx;
          bs[j].vy -= dot * ny;
        }
      }
    }
  }

  // Speed limits: keep things lively but not chaotic
  for (let i = 0; i < n; i++) {
    const speed = Math.sqrt(bs[i].vx * bs[i].vx + bs[i].vy * bs[i].vy);
    if (speed > maxSpeed) {
      bs[i].vx = (bs[i].vx / speed) * maxSpeed;
      bs[i].vy = (bs[i].vy / speed) * maxSpeed;
    } else if (speed < minSpeed && speed > 0) {
      bs[i].vx = (bs[i].vx / speed) * minSpeed;
      bs[i].vy = (bs[i].vy / speed) * minSpeed;
    }
  }
}

// ─── PhysicsCanvas ────────────────────────────────────────────────────────────

function PhysicsCanvas({ items, selected, onToggle, W, H, maxSpeed = 2.2, minSpeed = 0.4, fixedFontSize }) {
  // Animated values for position (no native driver — driven by setValue each frame)
  const animX = useRef(items.map(() => new Animated.Value(-500))).current;
  const animY = useRef(items.map(() => new Animated.Value(-500))).current;
  // Scale for tap feedback (native driver OK — separate transform layer)
  const scaleAnims = useRef(items.map(() => new Animated.Value(1))).current;

  const physicsRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    // Build physics state — scale initial speed to [minSpeed, minSpeed + range]
    const init = initPhysics(items, W, H);
    const initSpeed = minSpeed + Math.random() * (maxSpeed - minSpeed) * 0.6;
    physicsRef.current = init.map((p, i) => ({
      x: p.x,
      y: p.y,
      vx: p.vx * initSpeed,
      vy: p.vy * initSpeed,
      r: items[i].size / 2,
    }));

    // Sync initial positions
    physicsRef.current.forEach((b, i) => {
      animX[i].setValue(b.x - b.r);
      animY[i].setValue(b.y - b.r);
    });

    const loop = () => {
      tickPhysics(physicsRef.current, W, H, maxSpeed, minSpeed);
      physicsRef.current.forEach((b, i) => {
        animX[i].setValue(b.x - b.r);
        animY[i].setValue(b.y - b.r);
      });
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []); // run once on mount

  const handlePress = useCallback((id, index) => {
    onToggle(id);
    Animated.sequence([
      Animated.spring(scaleAnims[index], { toValue: 0.80, speed: 60, useNativeDriver: true }),
      Animated.spring(scaleAnims[index], { toValue: 1,    friction: 4, useNativeDriver: true }),
    ]).start();
  }, [onToggle]);

  return (
    <View style={{ width: W, height: H, overflow: 'hidden' }}>
      {items.map((bubble, i) => {
        const isSelected = selected.has(bubble.id);
        return (
          // Outer view: position driven by physics (no native driver)
          <Animated.View
            key={bubble.id}
            style={{
              position: 'absolute',
              width: bubble.size,
              height: bubble.size,
              transform: [{ translateX: animX[i] }, { translateY: animY[i] }],
              // Glow when selected
              shadowColor: isSelected ? bubble.color : 'transparent',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: isSelected ? 0.75 : 0,
              shadowRadius: isSelected ? 14 : 0,
              elevation: isSelected ? 10 : 0,
            }}
          >
            {/* Inner view: scale for tap bounce (native driver) */}
            <Animated.View style={{ flex: 1, transform: [{ scale: scaleAnims[i] }] }}>
              <TouchableOpacity
                onPress={() => handlePress(bubble.id, i)}
                activeOpacity={0.9}
                style={[
                  styles.bubble,
                  {
                    borderRadius: bubble.size / 2,
                    backgroundColor: isSelected ? bubble.color : bubble.color + '22',
                    borderColor: bubble.color,
                    borderWidth: isSelected ? 2.5 : 1.5,
                  },
                ]}
              >
                <Text
                  style={{
                    color: isSelected ? '#fff' : bubble.color,
                    fontSize: fixedFontSize ?? Math.round(bubble.size * 0.155),
                    fontWeight: isSelected ? '700' : '600',
                    textAlign: 'center',
                    paddingHorizontal: Math.round(bubble.size * 0.1),
                    lineHeight: (fixedFontSize ?? Math.round(bubble.size * 0.155)) * 1.25,
                  }}
                  numberOfLines={bubble.label.includes(' ') ? 2 : 1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {bubble.label}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </Animated.View>
        );
      })}
    </View>
  );
}

// ─── BubbleScreen ─────────────────────────────────────────────────────────────

export default function BubbleScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [selectedGenres, setSelectedGenres] = useState(new Set());
  const [selectedMoods, setSelectedMoods] = useState(new Set());
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const isStep1 = step === 1;
  const genrePills = GENRES.filter((b) => selectedGenres.has(b.id));
  const moodPills = MOODS.filter((b) => selectedMoods.has(b.id));

  const HEADER_H = 72;
  const BOTTOM_H = 110 + insets.bottom;
  const CANVAS_H = SH - insets.top - HEADER_H - BOTTOM_H;

  const toggleGenre = useCallback((id) => {
    setSelectedGenres((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const toggleMood = useCallback((id) => {
    setSelectedMoods((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const transition = (fn) => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
      fn();
      Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true }).start();
    });
  };

  const goBack = () => {
    if (step === 2) transition(() => setStep(1));
    else navigation.goBack();
  };

  const goToStep2 = () => transition(() => setStep(2));

  const handleGenerate = async () => {
    const genreLabels = GENRES.filter((b) => selectedGenres.has(b.id)).map((b) => b.label);
    const moodLabels = MOODS
      .filter((b) => selectedMoods.has(b.id))
      .map((b) => b.label.replace(/^\p{Emoji}\s*/u, '').trim());
    const moodText = [...genreLabels, ...moodLabels].join(' + ');

    navigation.navigate('Loading');
    try {
      const geminiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
      const spotifyId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID;
      const spotifySecret = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_SECRET;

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
    } catch {
      navigation.goBack();
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { height: HEADER_H }]}>
        <TouchableOpacity onPress={goBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <Text style={styles.backBtn}>←</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>{isStep1 ? 'Genres musicaux' : 'Ton ambiance'}</Text>
          <Text style={styles.subtitle}>
            {isStep1 ? 'Choisis ce que tu écoutes' : 'Choisis l\'atmosphère que tu veux'}
          </Text>
        </View>
        {/* Step indicator */}
        <View style={styles.stepIndicator}>
          <View style={styles.stepRow}>
            <View style={[styles.stepPill, isStep1 && styles.stepPillActive]}>
              <Text style={[styles.stepLabel, isStep1 && styles.stepLabelActive]}>1</Text>
            </View>
            <View style={styles.stepConnector} />
            <View style={[styles.stepPill, !isStep1 && styles.stepPillActive]}>
              <Text style={[styles.stepLabel, !isStep1 && styles.stepLabelActive]}>2</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Physics canvas — key forces remount (fresh physics) on step change */}
      <Animated.View style={{ opacity: fadeAnim }}>
        <PhysicsCanvas
          key={`step-${step}`}
          items={isStep1 ? GENRES : MOODS}
          selected={isStep1 ? selectedGenres : selectedMoods}
          onToggle={isStep1 ? toggleGenre : toggleMood}
          W={SW}
          H={CANVAS_H}
          maxSpeed={isStep1 ? 0.7 : 0.9}
          minSpeed={isStep1 ? 0.15 : 0.2}
          fixedFontSize={isStep1 ? undefined : 13}
        />
      </Animated.View>

      {/* Bottom bar */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        {/* Mood pills — step 2 only */}
        {!isStep1 && moodPills.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pillsRow}
          >
            {moodPills.map((b) => (
              <View key={b.id} style={[styles.pill, { borderColor: b.color }]}>
                <Text style={[styles.pillText, { color: b.color }]}>
                  {b.label.replace(/^\p{Emoji}\s*/u, '').trim()}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

        {isStep1 ? (
          <TouchableOpacity
            style={[styles.btn, selectedGenres.size === 0 && styles.btnDisabled]}
            onPress={goToStep2}
            disabled={selectedGenres.size === 0}
            activeOpacity={0.85}
          >
            <Text style={[styles.btnText, selectedGenres.size === 0 && styles.btnTextDisabled]}>
              {selectedGenres.size > 0
                ? `Continuer  ·  ${selectedGenres.size} genre${selectedGenres.size > 1 ? 's' : ''} →`
                : 'Choisis au moins 1 genre'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.btn} onPress={handleGenerate} activeOpacity={0.85}>
            <Text style={styles.btnText}>
              {selectedMoods.size > 0
                ? `Créer la playlist  ·  ${selectedMoods.size} mood${selectedMoods.size > 1 ? 's' : ''}`
                : 'Créer la playlist'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
  },
  backBtn: { fontSize: 24, color: COLORS.text, width: 32 },
  headerCenter: { flex: 1, alignItems: 'center' },
  title: { fontSize: FONTS.sizes.xl, fontWeight: FONTS.weights.extrabold, color: COLORS.text },
  subtitle: { fontSize: FONTS.sizes.sm, color: COLORS.textSecondary, marginTop: 2 },
  stepIndicator: { width: 44, alignItems: 'flex-end' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepPill: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: COLORS.surfaceElevated,
    justifyContent: 'center', alignItems: 'center',
  },
  stepPillActive: { backgroundColor: COLORS.primary },
  stepLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  stepLabelActive: { color: COLORS.black },
  stepConnector: { width: 10, height: 2, backgroundColor: COLORS.surfaceElevated, borderRadius: 1 },

  genreRecap: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    gap: 6,
  },
  recapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 5,
  },
  recapDot: { width: 6, height: 6, borderRadius: 3 },
  recapText: { fontSize: 12, fontWeight: '600' },

  bubble: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  bottomBar: {
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  pillsRow: { flexDirection: 'row', paddingBottom: SPACING.sm, gap: 6 },
  pill: { borderWidth: 1, borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: FONTS.sizes.xs, fontWeight: FONTS.weights.medium },

  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnDisabled: { backgroundColor: COLORS.surfaceElevated },
  btnText: { color: COLORS.black, fontSize: FONTS.sizes.md, fontWeight: FONTS.weights.bold },
  btnTextDisabled: { color: COLORS.textMuted },
});
