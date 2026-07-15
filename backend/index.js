// KODBANK Backend - Express API. Load env first so all modules see process.env.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const { testConnection } = require('./db');
const authRoutes = require('./routes/auth');
const bankingRoutes = require('./routes/banking');
const kaiRoutes = require('./routes/kai');

const app = express();
const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'dev-secret-change-me';
    console.warn('⚠️ JWT_SECRET not set; using a dev default. Set JWT_SECRET in backend/.env for production.');
}

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use((req, res, next) => {
    if (
        req.path === '/' ||
        req.path === '/register' ||
        req.path === '/dashboard' ||
        req.path === '/kai.html' ||
        req.path.endsWith('.html')
    ) {
        res.set('Cache-Control', 'no-store');
    }
    next();
});

app.use(express.static(path.join(__dirname, '../frontend')));

app.use('/', authRoutes);
app.use('/', bankingRoutes);
app.use('/', kaiRoutes);

app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../frontend/login.html')));
app.get('/register', (req, res) => res.sendFile(path.join(__dirname, '../frontend/register.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, '../frontend/dashboard.html')));
app.get('/kai.html', (req, res) => res.sendFile(path.join(__dirname, '../frontend/kai.html')));

async function start() {
    const ok = await testConnection();
    if (!ok) {
        console.warn('⚠️ Database not connected. Frontend will load; login/API will fail until .env is set.');
    }
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

start();
