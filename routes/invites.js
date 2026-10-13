import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { BOOKING_COLUMNS, toBookings, findBooking } from '../lib/bookings.js';

const router = Router();

// POST /invites: booking owner adds a user to the invite list
router.post('/', requireAuth, async (req, res) => {
    const { bookingId, invitedUserId } = req.body ?? {};
    if (!bookingId || !invitedUserId)
        return res.status(400).json({ error: 'bookingId and invitedUserId are required.' });

    const booking = await findBooking(String(bookingId));
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (booking.userId !== req.user.id)
        return res.status(403).json({ error: 'Only the booking owner can invite people.' });

    const [users] = await pool.query('SELECT id FROM users WHERE id = ?', [String(invitedUserId)]);
    if (users.length === 0) return res.status(404).json({ error: 'User not found.' });

    // INSERT IGNORE: inviting someone twice succeeds without creating a duplicate
    await pool.query(
        'INSERT IGNORE INTO booking_invites (bookingId, userId) VALUES (?, ?)',
        [booking.id, String(invitedUserId)]
    );
    res.json({ message: 'User invited to the booking.' });
});

// GET /invites: bookings I own or am invited to
router.get('/', requireAuth, async (req, res) => {
    const [rows] = await pool.query(
        `SELECT ${BOOKING_COLUMNS} FROM bookings
     WHERE userId = ? OR id IN (SELECT bookingId FROM booking_invites WHERE userId = ?)
     ORDER BY startTime`,
        [req.user.id, req.user.id]
    );
    res.json(await toBookings(rows));
});

export default router;