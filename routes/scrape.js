import { Router } from 'express';
import * as cheerio from 'cheerio';
import { optionalAuth } from '../middleware/auth.js';
import 'dotenv/config';
import { randomUUID } from 'crypto';
import pool from '../db.js';

const router = Router();
const VENUE_URL = 'https://utasbot.dev/static/venue-hire.html';

// GET /scrape: room names from the UTAS venue hire tables
router.get('/', optionalAuth, async (req, res) => {
    let html;
    try {
        const response = await fetch(VENUE_URL, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        html = await response.text();
    } catch (err) {
        console.error('Scrape failed:', err.message);
        return res.status(502).json({ error: 'Could not reach the venue directory. Please try again later.' });
    }

    const $ = cheerio.load(html);
    const names = new Set();   // a Set removes duplicates automatically

    // Each venue table has a header row: Type | Name | Room ID | Area | Capacity.
    // Find the "Name" column by its header text, then read that cell from every row.
    $('table').each((_, table) => {
        const headers = $(table).find('thead th')
            .map((_, th) => $(th).text().trim().toLowerCase()).get();
        const nameCol = headers.indexOf('name');
        if (nameCol === -1) return;   // not a venue table, skip it

        $(table).find('tbody tr').each((_, row) => {
            const cell = $(row).find('td').eq(nameCol);
            cell.find('br').replaceWith('\n');                // "Name<br>(AV supported)"
            const name = cell.text().split('\n')[0]           // keep only the first line
                .replace(/[*^]/g, '')                               // drop footnote asterisks
                .replace(/\s+/g, ' ')
                .trim();
            if (name) names.add(name);
        });
    });

    const rooms = [...names].map(name => ({
        name,
        targetUrl: process.env.ROOM_SERVICE_URL,
        interfaceType: 'whiteboard',
        userId: req.user?.id ?? null
    }));

    // Save each scraped room; INSERT IGNORE skips names that already exist
    // (the UNIQUE name column), so scraping twice never creates duplicates
    let added = 0;
    for (const room of rooms) {
        const [result] = await pool.query(
            'INSERT IGNORE INTO rooms (id, name, targetUrl, interfaceType, userId) VALUES (?, ?, ?, ?, ?)',
            [randomUUID(), room.name, room.targetUrl, room.interfaceType, room.userId]
        );
        added += result.affectedRows;
    }
    console.log(`Scrape: ${rooms.length} found, ${added} new rooms saved`);

    res.json(rooms);
});

export default router;