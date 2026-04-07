const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

async function callGemini(prompt, apiKey, temperature = 0.2) {
  const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        topK: 20,
        topP: 0.85,
        maxOutputTokens: 512,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gemini error: ${response.status}`);
  }
  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const rawText = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  return rawText.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
}

/**
 * Analyse le mood et retourne des paramètres Spotify précis.
 * Returns: { emotion, emotionEn, genres, audioFeatures, searchQuery, description }
 */
export async function analyzeMood(moodText, apiKey) {
  const prompt = `Tu es un expert en musicologie. Analyse ce texte (peut être une description d'humeur OU une demande musicale directe) :
"${moodText}"

Réponds UNIQUEMENT avec un JSON valide (sans markdown ni backticks) :
{
  "emotion": "émotion principale en français (ex: joyeux, triste, énergique, calme, romantique, mélancolique, nostalgique)",
  "emotionEn": "une parmi : happy, sad, energetic, calm, romantic, melancholic, angry, nostalgic",
  "genres": ["genre1", "genre2", "genre3"],
  "audioFeatures": {
    "valence": 0.0,
    "energy": 0.0,
    "danceability": 0.0,
    "acousticness": 0.0
  },
  "artists": [],
  "suggestedTracks": [],
  "searchQuery": "requête de recherche Spotify précise en anglais",
  "description": "description poétique du mood en français (1 phrase)"
}

Règles IMPORTANTES :
- "artists" : liste des artistes EXPLICITEMENT mentionnés dans le texte (ex: ["Bruno Mars"]). Vide [] si aucun artiste cité.
- "suggestedTracks" : Toujours lister 8 entrées au format EXACT "Titre du morceau - Artiste Original" (toujours l'artiste qui a créé l'œuvre originale, jamais une reprise).

  RÈGLE DE PRÉCISION DISCOGRAPHIQUE (PRIORITAIRE) :
  * Si le texte mentionne "dernier album", "récent", "nouveau", "2024", "2025" ou un album spécifique → utilise EXCLUSIVEMENT les titres réels de cet album. Sois FACTUEL, pas créatif.
  * Si un artiste est mentionné sans précision d'album → pioche dans toute sa discographie en choisissant ses titres les plus représentatifs et connus.
  * Si le texte est un mood général sans artiste → suggère des titres qui correspondent exactement à ce mood.
  * Ne jamais inventer des titres. Si tu n'es pas certain d'un titre, préfère un titre connu et vérifié.
  * Ne jamais mélanger des titres de différents artistes quand un artiste spécifique est demandé.

  Exemples :
  * "dernier album Bruno Mars" → utilise les vrais titres du dernier album solo de Bruno Mars paru (Risk It All, Cha Cha Cha, I Just Might, God Was Showing Off, Why You Wanna Fight?, On My Soul, Something Serious, Nothing Left)
  * "Bruno Mars romantique" → ["Just the Way You Are - Bruno Mars", "Marry You - Bruno Mars", "When I Was Your Man - Bruno Mars", "Talking to the Moon - Bruno Mars", "Versace on the Floor - Bruno Mars", "Die With A Smile - Bruno Mars", "It Will Rain - Bruno Mars", "Grenade - Bruno Mars"]
  * "nostalgique dimanche" → ["The Night We Met - Lord Huron", "Fast Car - Tracy Chapman", "Skinny Love - Bon Iver", "Vienna - Billy Joel", "Holocene - Bon Iver", "Re: Stacks - Bon Iver", "First Day of My Life - Bright Eyes", "Such Great Heights - The Postal Service"]
  * "R&B + Romantique" → ["Crazy in Love - Beyoncé", "All of Me - John Legend", "Adorn - Miguel", "Love on Top - Beyoncé", "Earned It - The Weeknd", "Sure Thing - Miguel", "Let's Get It On - Marvin Gaye", "Sexual Healing - Marvin Gaye"]
  * TOUJOURS utiliser l'artiste principal original (pas de featured artist secondaire dans le nom)
- "searchQuery" :
  * Si un artiste est mentionné → commence par son nom : "Bruno Mars romantic love songs"
  * Sinon → cite UN artiste populaire du genre + mood pour ancrer la recherche Spotify :
    - romantic/soul → "Beyoncé romantic love" ou "John Legend soul love ballads"
    - sad/heartbreak → "Adele heartbreak sad ballads" ou "Billie Eilish melancholic"
    - energetic/workout → "Drake energetic hip-hop" ou "Dua Lipa dance pop energy"
    - happy/summer → "Harry Styles feel good pop" ou "Pharrell Williams happy vibes"
    - chill/calm → "Frank Ocean chill smooth" ou "Mac Miller mellow chill"
    - nostalgic → "The Weeknd 80s nostalgia pop" ou "Bruno Mars throwback"
    - party/fête → "Beyoncé party banger dance" ou "Rihanna party hits"
  * Toujours en anglais, 4-6 mots, OBLIGATOIREMENT ancré sur un artiste ou groupe reconnu
- "genres" : choisis 3 parmi cette liste EXACTE de genres Spotify valides :
  acoustic, ambient, blues, chill, classical, club, dance, electronic, folk, funk,
  gospel, groove, guitar, happy, hip-hop, house, indie, indie-pop, jazz, k-pop,
  latin, metal, new-age, opera, piano, pop, punk, r-n-b, rainy-day, reggae,
  rock, romance, sad, singer-songwriter, sleep, soul, study, summer, trip-hop, work-out
- "audioFeatures" : valeurs entre 0.0 et 1.0 selon le mood :
  * valence = positivité/bonheur (0=triste, 1=joyeux)
  * energy = intensité (0=calme, 1=énergique)
  * danceability = envie de danser (0=statique, 1=dansant)
  * acousticness = acoustique vs électronique (0=électro, 1=acoustique)`;

  const cleaned = await callGemini(prompt, apiKey, 0.2);
  try {
    const parsed = JSON.parse(cleaned);
    console.log('[Gemini] Result:', JSON.stringify(parsed));
    return parsed;
  } catch (parseErr) {
    console.log('[Gemini] Parse error:', parseErr.message, '| Raw:', cleaned);
    throw new Error('Gemini returned an invalid JSON response.');
  }
}

/**
 * Génère 5 suggestions personnalisées basées sur le profil de goûts de l'utilisateur.
 * @param {{ topArtists: string[], topGenres: string[] }} profile
 * @param {string} currentMood  — mood text de la session courante
 * @param {string} apiKey
 * @returns {{ suggestedTracks: string[], reason: string }}
 */
export async function getPersonalizedSuggestions(profile, currentMood, apiKey) {
  const prompt = `Tu es un expert en musique et en recommandation personnalisée.

Profil d'écoute de l'utilisateur (basé sur son historique) :
- Artistes favoris : ${profile.topArtists.join(', ')}
- Genres favoris : ${profile.topGenres.join(', ')}

Mood actuel : "${currentMood}"

Suggère 5 titres d'artistes SIMILAIRES (pas les mêmes artistes, mais dans le même univers musical) qui correspondent au mood actuel. Pense aux artistes qui partagent le même style, la même époque ou les mêmes influences.

Réponds UNIQUEMENT avec un JSON valide (sans markdown) :
{
  "suggestedTracks": ["Titre - Artiste", "Titre - Artiste", "Titre - Artiste", "Titre - Artiste", "Titre - Artiste"],
  "reason": "Courte phrase en français expliquant pourquoi ces titres, ex: 'Parce que vous aimez Bruno Mars, vous pourriez aimer...'"
}

Règles :
- Format EXACT : "Titre du morceau - Artiste Principal" (artiste original, jamais une reprise)
- Artistes différents des favoris mais dans le même univers
- Titres réels et vérifiables, pas inventés
- 5 titres exactement`;

  const cleaned = await callGemini(prompt, apiKey, 0.3);
  try {
    const parsed = JSON.parse(cleaned);
    console.log('[Gemini] Personalized:', JSON.stringify(parsed));
    return parsed;
  } catch {
    throw new Error('Gemini personalized suggestions: invalid JSON');
  }
}
