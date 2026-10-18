import { Router } from 'express';
import * as cheerio from 'cheerio';

const router = Router();

// Avatar: The Last Airbender quotes from Wikiquote's public MediaWiki API (a JSON web service).
// The three season pages are downloaded once, every quote is pulled out, and the list is cached.
const API = 'https://en.wikiquote.org/w/api.php';
const PAGES = [1, 2, 3].map(n => `Avatar: The Last Airbender (season ${n})`);
const CHARACTERS = ['Iroh', 'Zuko', 'Azula', 'Aang', 'Toph', 'Katara', 'Sokka'];
const CACHE_HOURS = 24;

let quotes = [];
let loadedAt = 0;
let loading = null;

async function fetchPage(title) {
    const params = new URLSearchParams({ action: 'parse', page: title, prop: 'text', format: 'json', formatversion: '2', redirects: '1' });
    const res = await fetch(`${API}?${params}`, {
        headers: { 'User-Agent': 'KIT514-RoomBooking/1.0 (UTAS student assignment)' },   // Wikimedia asks every client to name itself
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw new Error(`Wikiquote returned ${res.status}`);
    const data = await res.json();
    if (!data.parse?.text) throw new Error(data.error?.info ?? 'Wikiquote sent no page text');
    return data.parse.text;
}

// "Iroh (flashback): [sips tea] Some words." -> { speaker: 'Iroh', text: 'Some words.' }
function parseLine(raw) {
    const match = raw.replace(/\s+/g, ' ').trim().match(/^([A-Z][\w' ]{1,25}?)(?: \([^)]*\))?: (.+)$/);
    if (!match) return null;
    const speaker = CHARACTERS.find(name => match[1].split(' ').includes(name));
    if (!speaker) return null;
    const text = match[2].replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    if (text.length < 40 || text.length > 220 || !/[.!?]["']?$/.test(text)) return null;   // skip tiny or cut-off lines
    return { speaker, text };
}

function extractQuotes(html) {
    const $ = cheerio.load(html);
    $('.mw-editsection, sup.reference, style, script').remove();
    const found = [];
    let episode = '';
    $('h2, h3, dd, li').each((_, el) => {
        if (el.tagName === 'h2' || el.tagName === 'h3') {
            episode = $(el).text().replace(/\[[^\]]*\]/g, '').trim();   // "The Boy in the Iceberg [1.1]" -> "The Boy in the Iceberg"
            return;
        }
        const own = $(el).clone();
        own.find('dl, ul, ol').remove();                               // only this line, not nested replies
        const line = parseLine(own.text());
        if (!line) return;
        const solo = el.tagName === 'li' || $(el).parent().children('dd').length === 1;   // a quote on its own, not mid-conversation
        found.push({ ...line, episode, solo });
    });
    return found;
}

async function loadQuotes() {
    const pages = await Promise.allSettled(PAGES.map(fetchPage));
    const all = pages.filter(p => p.status === 'fulfilled').flatMap(p => extractQuotes(p.value));
    if (all.length === 0) {
        const failed = pages.find(p => p.status === 'rejected');
        throw new Error(failed ? failed.reason.message : 'No quotes found on the Wikiquote pages');
    }
    const solo = all.filter(q => q.solo);
    quotes = solo.length >= 20 ? solo : all;
    loadedAt = Date.now();
    console.log(`[quote] Loaded ${quotes.length} Avatar quotes from Wikiquote`);
}

async function getQuotes() {
    if (quotes.length && Date.now() - loadedAt < CACHE_HOURS * 3600 * 1000) return quotes;
    loading ??= loadQuotes().finally(() => { loading = null; });   // one download, even if many requests arrive together
    try {
        await loading;
    } catch (err) {
        if (!quotes.length) throw err;                                // nothing cached yet
        console.warn('[quote] Refresh failed, keeping cached quotes:', err.message);
    }
    return quotes;
}

getQuotes().catch(err => console.warn('[quote] Could not preload quotes:', err.message));   // warm the cache at startup

// GET /quote: a random Avatar quote, with 418 I'm a Teapot (Iroh approves)
router.get('/', async (req, res) => {
    let list;
    try {
        list = await getQuotes();
    } catch (err) {
        console.error('[quote]', err.message);
        return res.status(502).json({ error: 'Could not reach the quote service. Try again soon.' });
    }
    const q = list[Math.floor(Math.random() * list.length)];
    res.status(418).json({
        quote: `${q.text} - ${q.speaker}`,                                         // the speaker shows in any front-end
        source: `Avatar: The Last Airbender${q.episode ? ` (${q.episode})` : ''}`  // the episode it came from
    });
});

export default router;