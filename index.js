import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import express from 'express';
import https from 'https';
import fs from 'fs';
import pool from './db.js';
import roomsRouter from './routes/rooms.js';
import bookingsRouter from './routes/bookings.js';
import invitesRouter from './routes/invites.js';
import quoteRouter from './routes/quote.js';
import scrapeRouter from './routes/scrape.js';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// CORS: allows the provided front-end to call this API
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, x-api-key, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, QUERY");
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// Service info (spec: name and student ID)
app.get('/info', (req, res) => {
    res.json({ name: "Nusaiba", studentId: "203819" });
});

// Routes
app.use('/rooms', roomsRouter);
app.use('/', authRouter);          // /register and /login
app.use('/users', usersRouter);
app.use('/bookings', bookingsRouter);
app.use('/invites', invitesRouter);
app.use('/quote', quoteRouter);
app.use('/scrape', scrapeRouter);

// Unknown endpoint: JSON 404 instead of Express's HTML page
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
});

// Bad JSON body or unexpected error: JSON response
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed')
        return res.status(400).json({ error: 'Request body is not valid JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
});

pool.query('SELECT 1')
    .then(() => console.log('MySQL connected'))
    .catch(err => console.error('MySQL connection failed:', err.message));

try {
    const options = {
        key: fs.readFileSync('/etc/ssl/private/apache-selfsigned.key'),
        cert: fs.readFileSync('/etc/ssl/certs/apache-selfsigned.crt')
    };
    https.createServer(options, app).listen(3389, () => console.log('HTTPS server running on port 3389'));
} catch (e) {
    console.error("Error starting HTTPS server:", e);
}