import express from 'express';
import https from 'https';
import fs from 'fs';

const app = express();
app.use(express.json());

// CORS: allows the provided front-end (a different website) to call your API
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, x-api-key, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, QUERY");
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

app.get('/info', (req, res) => {
    res.json({ name: "Nusaiba" });
});

try {
    const options = {
        key: fs.readFileSync('/etc/ssl/private/apache-selfsigned.key'),
        cert: fs.readFileSync('/etc/ssl/certs/apache-selfsigned.crt')
    };
    https.createServer(options, app).listen(3389, () => console.log('HTTPS server running on port 3389'));
} catch (e) {
    console.error("Error starting HTTPS server:", e);
}