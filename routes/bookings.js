import { Router } from 'express';
import { randomUUID } from 'crypto';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { BOOKING_COLUMNS, toBookings, findBooking } from '../lib/bookings.js';

const router = Router();

// Returns an error message, or null if valid
function validateBooking(body, requireRoom) {
    const { name, roomId, startTime, endTime } = body ?? {};
    if (typeof name !== 'string' || name.trim().length < 3)
        return 'Meeting name is required and must be at least 3 characters.';
    if (requireRoom && (roomId == null || String(roomId).trim() === ''))
        return 'roomId is required.';
    if (typeof startTime !== 'string' || isNaN(new Date(startTime)))
        return 'startTime is required and must be an ISO 8601 date-time.';
    if (typeof endTime !== 'string' || isNaN(new Date(endTime)))
        return 'endTime is required and must be an ISO 8601 date-time.';
    if (new Date(endTime) <= new Date(startTime))
        return 'endTime must be after startTime.';
    return null;
}

// True if another booking in this room overlaps [start, end)
async function hasOverlap(roomId, start, end, excludeId = '') {
    const [rows] = await pool.query(
        'SELECT id FROM bookings WHERE roomId = ? AND startTime < ? AND endTime > ? AND id <> ? LIMIT 1',
        [roomId, end, start, excludeId]
    );
    return rows.length > 0;
}

// QUERY /bookings/status (POST also accepted): which booking is happening now?
// Must be defined BEFORE '/:id', or "status" would be treated as an ID
router.all('/status', async (req, res, next) => {
    if (req.method !== 'QUERY' && req.method !== 'POST') return next();
    const roomId = req.body?.roomId ?? req.query.roomId;
    if (!roomId) return res.status(400).json({ error: 'roomId is required.' });

    const now = new Date();
    const [rows] = await pool.query(
        'SELECT id FROM bookings WHERE roomId = ? AND startTime <= ? AND endTime >= ? ORDER BY startTime LIMIT 1',
        [String(roomId), now, now]
    );
    res.json({ bookingId: rows[0]?.id ?? null });
});

// GET /bookings: active and future bookings
router.get('/', requireAuth, async (req, res) => {
    const [rows] = await pool.query(
        `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE endTime >= ? ORDER BY startTime`,
        [new Date()]
    );
    res.json(await toBookings(rows));
});

// GET /bookings/:id
router.get('/:id', async (req, res) => {
    const booking = await findBooking(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    res.json(booking);
});

// POST /bookings: create; the owner is automatically invited
router.post('/', requireAuth, async (req, res) => {
    const error = validateBooking(req.body, true);
    if (error) return res.status(400).json({ error });

    const roomId = String(req.body.roomId);
    const [rooms] = await pool.query('SELECT id FROM rooms WHERE id = ?', [roomId]);
    if (rooms.length === 0) return res.status(404).json({ error: 'Room not found.' });

    const start = new Date(req.body.startTime);
    const end = new Date(req.body.endTime);
    if (await hasOverlap(roomId, start, end))
        return res.status(409).json({ error: 'This room is already booked during that time.' });

    const booking = {
        id: randomUUID(),
        name: req.body.name.trim(),
        roomId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        userId: req.user.id,
        invitedUserIds: [req.user.id]
    };
    await pool.query(
        'INSERT INTO bookings (id, name, roomId, startTime, endTime, userId) VALUES (?, ?, ?, ?, ?, ?)',
        [booking.id, booking.name, roomId, start, end, req.user.id]
    );
    await pool.query('INSERT INTO booking_invites (bookingId, userId) VALUES (?, ?)', [booking.id, req.user.id]);
    res.status(201).json(booking);
});

// PUT /bookings/:id: owner only; checks run 404 -> 403 -> 400 -> 409
router.put('/:id', requireAuth, async (req, res) => {
    const existing = await findBooking(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Booking not found.' });
    if (existing.userId !== req.user.id)
        return res.status(403).json({ error: 'Only the booking owner can edit this booking.' });

    const error = validateBooking(req.body, false);
    if (error) return res.status(400).json({ error });

    const start = new Date(req.body.startTime);
    const end = new Date(req.body.endTime);
    if (await hasOverlap(existing.roomId, start, end, existing.id))
        return res.status(409).json({ error: 'This room is already booked during that time.' });

    await pool.query(
        'UPDATE bookings SET name = ?, startTime = ?, endTime = ? WHERE id = ?',
        [req.body.name.trim(), start, end, existing.id]
    );
    res.json(await findBooking(existing.id));
});

// DELETE /bookings/:id: owner only
router.delete('/:id', requireAuth, async (req, res) => {
    const existing = await findBooking(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Booking not found.' });
    if (existing.userId !== req.user.id)
        return res.status(403).json({ error: 'Only the booking owner can delete this booking.' });

    await pool.query('DELETE FROM bookings WHERE id = ?', [existing.id]);
    res.status(204).end();
});

export default router;