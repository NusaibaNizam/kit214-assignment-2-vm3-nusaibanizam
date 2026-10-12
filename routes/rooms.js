import { Router } from 'express';
import { randomUUID } from 'crypto';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const COLUMNS = 'id, name, targetUrl, interfaceType, userId';

// Returns an error message if the body is invalid, or null if it's fine
function validateRoom(body) {
    const { name, targetUrl, interfaceType = 'whiteboard' } = body ?? {};
    if (typeof name !== 'string' || name.trim().length < 3)
        return 'Room name is required and must be at least 3 characters.';
    if (typeof targetUrl !== 'string' || !URL.canParse(targetUrl))
        return 'targetUrl is required and must be a valid URL.';
    if (!['whiteboard', 'custom'].includes(interfaceType))
        return "interfaceType must be 'whiteboard' or 'custom'.";
    return null;
}

// GET /rooms: list all rooms
router.get('/', async (req, res) => {
    const [rooms] = await pool.query(`SELECT ${COLUMNS} FROM rooms ORDER BY createdAt`);
    res.json(rooms);
});

// GET /rooms/:id: one room
router.get('/:id', async (req, res) => {
    const [rows] = await pool.query(`SELECT ${COLUMNS} FROM rooms WHERE id = ?`, [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Room not found.' });
    res.json(rows[0]);
});

// POST /rooms: create a room
router.post('/', requireAuth, async (req, res) => {
    const error = validateRoom(req.body);
    if (error) return res.status(400).json({ error });

    const room = {
        id: randomUUID(),
        name: req.body.name.trim(),
        targetUrl: req.body.targetUrl,
        interfaceType: req.body.interfaceType ?? 'whiteboard',
        userId: req.user.id != null ? String(req.user.id) : null
    };

    try {
        await pool.query(
            'INSERT INTO rooms (id, name, targetUrl, interfaceType, userId) VALUES (?, ?, ?, ?, ?)',
            [room.id, room.name, room.targetUrl, room.interfaceType, room.userId]
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY')
            return res.status(409).json({ error: `A room named "${room.name}" already exists.` });
        throw err;
    }
    res.status(201).json(room);
});

// PUT /rooms/:id: update a room
router.put('/:id', requireAuth, async (req, res) => {
    // 1. Does the room exist? (404 takes priority over 400)
    const [existing] = await pool.query('SELECT id FROM rooms WHERE id = ?', [req.params.id]);
    if (existing.length === 0) return res.status(404).json({ error: 'Room not found.' });

    // 2. Is the new data valid?
    const error = validateRoom(req.body);
    if (error) return res.status(400).json({ error });

    // 3. Update (409 if the new name is taken by another room)
    const name = req.body.name.trim();
    try {
        await pool.query(
            'UPDATE rooms SET name = ?, targetUrl = ?, interfaceType = ? WHERE id = ?',
            [name, req.body.targetUrl, req.body.interfaceType ?? 'whiteboard', req.params.id]
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY')
            return res.status(409).json({ error: `A room named "${name}" already exists.` });
        throw err;
    }

    const [rows] = await pool.query(`SELECT ${COLUMNS} FROM rooms WHERE id = ?`, [req.params.id]);
    res.json(rows[0]);
});

// DELETE /rooms/:id: delete a room
router.delete('/:id', requireAuth, async (req, res) => {
    const [result] = await pool.query('DELETE FROM rooms WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Room not found.' });
    res.status(204).end();
});

export default router;