import jwt from 'jsonwebtoken';
import 'dotenv/config';

// Checks the "Authorization: Bearer <token>" header.
// On success, puts the logged-in user on req.user and continues.
export function requireAuth(req, res, next) {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token)
        return res.status(401).json({ error: 'Authentication required. Please log in.' });

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { id: payload.userId, username: payload.username };
        next();
    } catch {
        return res.status(401).json({ error: 'Invalid or expired token. Please log in again.' });
    }
}

// Like requireAuth, but doesn't reject requests without a token
export function optionalAuth(req, res, next) {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme === 'Bearer' && token) {
        try {
            const payload = jwt.verify(token, process.env.JWT_SECRET);
            req.user = { id: payload.userId, username: payload.username };
        } catch { /* invalid token: continue as guest */ }
    }
    next();
}