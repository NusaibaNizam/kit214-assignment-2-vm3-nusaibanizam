import { Router } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../db.js';
import 'dotenv/config';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function validateCredentials(body) {
    const { username, password } = body ?? {};
    if (typeof username !== 'string' || username.trim().length < 3)
        return 'Username is required and must be at least 3 characters.';
    if (typeof password !== 'string' || password.length < 6)
        return 'Password is required and must be at least 6 characters.';
    return null;
}

// POST /register: create a user with a hashed password
router.post('/register', async (req, res) => {
    const error = validateCredentials(req.body);
    if (error) return res.status(400).json({ error });

    const username = req.body.username.trim();
    const passwordHash = await bcrypt.hash(req.body.password, 10);

    try {
        await pool.query(
            'INSERT INTO users (id, username, passwordHash) VALUES (?, ?, ?)',
            [randomUUID(), username, passwordHash]
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY')
            return res.status(409).json({ error: `The username "${username}" is already taken.` });
        throw err;
    }
    res.status(201).json({ message: 'User registered successfully.' });
});

// POST /login: check password, return a signed JWT
router.post('/login', async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password)
        return res.status(400).json({ error: 'Username and password are required.' });

    const [rows] = await pool.query(
        'SELECT id, username, passwordHash FROM users WHERE username = ?', [username.trim()]
    );
    const user = rows[0];

    // Same message either way, so attackers can't tell which usernames exist
    if (!user || !(await bcrypt.compare(password, user.passwordHash)))
        return res.status(401).json({ error: 'Invalid username or password.' });

    const token = jwt.sign(
        { userId: user.id, username: user.username },
        process.env.JWT_SECRET,
        { expiresIn: '8h' }
    );
    res.json({ token, message: 'Login successful.', userId: user.id, username: user.username });
});

// GET /verify: used by the Room service (VM2) to check a user's token with this service
router.get('/verify', requireAuth, (req, res) => {
    res.json({ valid: true, userId: req.user.id, username: req.user.username });
});

export default router;