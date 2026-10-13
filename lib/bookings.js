import pool from '../db.js';

export const BOOKING_COLUMNS = 'id, name, roomId, startTime, endTime, userId';

// Converts database rows into the spec's Booking format,
// adding the invitedUserIds array from booking_invites
export async function toBookings(rows) {
    if (rows.length === 0) return [];
    const [invites] = await pool.query(
        'SELECT bookingId, userId FROM booking_invites WHERE bookingId IN (?)',
        [rows.map(r => r.id)]
    );
    return rows.map(r => ({
        id: r.id,
        name: r.name,
        roomId: r.roomId,
        startTime: r.startTime.toISOString(),
        endTime: r.endTime.toISOString(),
        userId: r.userId,
        invitedUserIds: invites.filter(i => i.bookingId === r.id).map(i => i.userId)
    }));
}

// One booking by ID, or null
export async function findBooking(id) {
    const [rows] = await pool.query(`SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = ?`, [id]);
    const [booking] = await toBookings(rows);
    return booking ?? null;
}