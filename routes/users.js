import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// GET /users: all users (password hashes deliberately NOT returned)
router.get('/', requireAuth, async (req, res) => {
    const [users] = await pool.query('SELECT id, username FROM users ORDER BY username');
    res.json(users);
});

// GET /users/:id: one user
router.get('/:id', requireAuth, async (req, res) => {
    const [rows] = await pool.query('SELECT id, username FROM users WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'User not found.' });
    res.json(rows[0]);
});

export default router;