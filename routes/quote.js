import { Router } from 'express';

const router = Router();
const API_URL = 'https://api.animechan.io/v1/quotes/random';

// One of these is picked at random each time the cache refreshes
const SOURCES = [
    'Attack on Titan', 'Demon Slayer', 'Bleach', 'Jujutsu Kaisen',
    'Chainsaw Man', 'Death Note', 'Fullmetal Alchemist: Brotherhood',
    'The Apothecary Diaries', 'Solo Leveling'
];

// Backup quotes, used only until the API has returned something
const FALLBACK_QUOTES = [
    '"If you win, you live. If you lose, you die. If you don\'t fight, you can\'t win!" - Eren Yeager, Attack on Titan',
    '"Dedicate your hearts!" - Erwin Smith, Attack on Titan',
    '"Set your heart ablaze." - Kyojuro Rengoku, Demon Slayer',
    '"Admiration is the furthest thing from understanding." - Sosuke Aizen, Bleach'
];

// Cache: at most one API call every 15 minutes, to stay within the free rate limit
const REFRESH_MS = 15 * 60 * 1000;
const cache = [];
let lastFetch = 0;

async function refreshCache() {
    if (Date.now() - lastFetch < REFRESH_MS) return;
    lastFetch = Date.now();

    const anime = SOURCES[Math.floor(Math.random() * SOURCES.length)];
    try {
        const response = await fetch(`${API_URL}?${new URLSearchParams({ anime })}`, {
            signal: AbortSignal.timeout(3000)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const { data } = await response.json();
        const text = `"${data.content}" - ${data.character.name}, ${data.anime.name}`;
        if (!cache.some(q => q.text === text)) {
            cache.push({ text, source: 'animechan.io' });
            if (cache.length > 100) cache.shift();
        }
        console.log(`Quote cached from ${anime} (cache size: ${cache.length})`);
    } catch (err) {
        console.error(`Quote API (${anime}):`, err.message);
    }
}

// GET /quote: random quote, returned with 418 I'm a Teapot
router.get('/', async (req, res) => {
    await refreshCache();
    // Until the cache has 5+ API quotes, mix in the built-in ones for variety
    const pool = cache.length >= 5
        ? cache
        : [...cache, ...FALLBACK_QUOTES.map(text => ({ text, source: 'local fallback' }))];
    const pick = pool[Math.floor(Math.random() * pool.length)];
    res.status(418).json({ quote: pick.text, source: pick.source });
});

export default router;