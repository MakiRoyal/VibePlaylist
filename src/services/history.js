import AsyncStorage from '@react-native-async-storage/async-storage';

const HISTORY_KEY = '@vibeplaylist_history';
const MAX_ENTRIES = 10;

export async function savePlaylist({ moodText, moodAnalysis, tracks }) {
  try {
    const history = await getHistory();
    const entry = {
      id: Date.now().toString(),
      moodText,
      moodAnalysis,
      tracks,
      createdAt: new Date().toISOString(),
    };
    const updated = [entry, ...history].slice(0, MAX_ENTRIES);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch (e) {
    console.log('[History] Save error:', e);
  }
}

export async function getHistory() {
  try {
    const data = await AsyncStorage.getItem(HISTORY_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function clearHistory() {
  try {
    await AsyncStorage.removeItem(HISTORY_KEY);
  } catch (e) {
    console.log('[History] Clear error:', e);
  }
}
