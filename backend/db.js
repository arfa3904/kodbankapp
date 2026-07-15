// Database connection for KODBANK backend.
//
// Supports:
// - MySQL via mysql2 (set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, optional DB_SSL=true)
// - A zero-config file DB fallback (for local dev when MySQL is not available)

const fs = require('fs/promises');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const mysql = require('mysql2/promise');

const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bank_user',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

if (process.env.DB_SSL === 'true') {
    dbConfig.ssl = { rejectUnauthorized: false };
}

let pool = mysql.createPool(dbConfig);
let mode = (process.env.DB_MODE || 'mysql').toLowerCase(); // mysql | file

const fileDbPath = path.join(__dirname, '.data', 'db.json');

async function ensureFileDb() {
    const dir = path.dirname(fileDbPath);
    await fs.mkdir(dir, { recursive: true });
    try {
        await fs.access(fileDbPath);
        // One-time migration for legacy local data:
        // older builds created users with 0 balance; move them to 500000 once.
        const raw = await fs.readFile(fileDbPath, 'utf8');
        const db = JSON.parse(raw || '{}');
        db.meta = db.meta || {};
        if (typeof db.meta.nextTxnId !== 'number') db.meta.nextTxnId = 1;
        if (!Array.isArray(db.BankTransferLog)) db.BankTransferLog = [];
        const alreadyMigrated = db?.meta?.defaultBalanceMigrated === true;
        if (!alreadyMigrated && Array.isArray(db.BankUser)) {
            let changed = false;
            for (const user of db.BankUser) {
                if (Number(user.balance) === 0) {
                    user.balance = 500000;
                    changed = true;
                }
            }
            db.meta.defaultBalanceMigrated = true;
            if (changed) {
                await fs.writeFile(fileDbPath, JSON.stringify(db, null, 2), 'utf8');
            } else {
                // Persist migration marker so we don't repeatedly scan/update.
                await fs.writeFile(fileDbPath, JSON.stringify(db, null, 2), 'utf8');
            }
        }
    } catch {
        const initial = {
            meta: { nextCid: 1, nextTokenId: 1, nextTxnId: 1, defaultBalanceMigrated: true },
            BankUser: [],
            BankUserJwt: [],
            BankTransferLog: []
        };
        await fs.writeFile(fileDbPath, JSON.stringify(initial, null, 2), 'utf8');
    }
}

async function readFileDb() {
    await ensureFileDb();
    const raw = await fs.readFile(fileDbPath, 'utf8');
    const db = JSON.parse(raw || '{}');
    // Guarantee the expected collections always exist as arrays. Legacy db.json
    // files written before a table existed (e.g. BankTransferLog) would
    // otherwise surface a missing key as `undefined`, and any .filter()/.map()
    // on it throws "Cannot read properties of undefined".
    db.meta = db.meta || {};
    if (!Array.isArray(db.BankUser)) db.BankUser = [];
    if (!Array.isArray(db.BankUserJwt)) db.BankUserJwt = [];
    if (!Array.isArray(db.BankTransferLog)) db.BankTransferLog = [];
    return db;
}

async function writeFileDb(db) {
    await ensureFileDb();
    await fs.writeFile(fileDbPath, JSON.stringify(db, null, 2), 'utf8');
}

function like(sql, prefix) {
    return sql.trim().toLowerCase().startsWith(prefix);
}

async function fileQuery(sql, params = []) {
    const q = sql.trim().replace(/\s+/g, ' ').toLowerCase();
    const db = await readFileDb();

    // INSERT INTO BankUser (Cname, Cpwd, balance, email) VALUES (?, ?, 500000, ?)
    if (like(q, 'insert into bankuser')) {
        const [Cname, Cpwd, email] = params;
        const emailNorm = String(email || '').trim().toLowerCase();
        if (db.BankUser.some(u => String(u.email).toLowerCase() === emailNorm)) {
            const err = new Error('Duplicate entry');
            err.code = 'ER_DUP_ENTRY';
            throw err;
        }
        const Cid = db.meta.nextCid++;
        db.BankUser.push({
            Cid,
            Cname: String(Cname || '').trim(),
            Cpwd: String(Cpwd || ''),
            balance: 500000,
            email: String(email || '').trim()
        });
        await writeFileDb(db);
        return { affectedRows: 1, insertId: Cid };
    }

    // SELECT Cid, Cname, Cpwd, email FROM BankUser WHERE email = ?
    if (q.includes('from bankuser where email = ?')) {
        const [email] = params;
        const emailNorm = String(email || '').trim().toLowerCase();
        return db.BankUser
            .filter(u => String(u.email).toLowerCase() === emailNorm)
            .map(u => ({ Cid: u.Cid, Cname: u.Cname, Cpwd: u.Cpwd, email: u.email }));
    }

    // SELECT Cname, balance FROM BankUser WHERE Cid = ?
    if (q.includes('select cname, balance from bankuser where cid = ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid === Number(Cid))
            .map(u => ({ Cname: u.Cname, balance: u.balance }));
    }

    // SELECT balance, Cname FROM BankUser WHERE Cid = ?
    if (q.includes('select balance, cname from bankuser where cid = ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid === Number(Cid))
            .map(u => ({ balance: u.balance, Cname: u.Cname }));
    }

    // SELECT Cid, Cname FROM BankUser WHERE Cid = ?
    if (q.includes('select cid, cname from bankuser where cid = ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid === Number(Cid))
            .map(u => ({ Cid: u.Cid, Cname: u.Cname }));
    }

    // SELECT Cid, Cname, email FROM BankUser WHERE Cid = ?
    if (q.includes('select cid, cname, email from bankuser where cid = ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid === Number(Cid))
            .map(u => ({ Cid: u.Cid, Cname: u.Cname, email: u.email }));
    }

    // SELECT Cid, Cname FROM BankUser WHERE email = ?
    if (q.includes('select cid, cname from bankuser where email = ?')) {
        const [email] = params;
        const emailNorm = String(email || '').trim().toLowerCase();
        return db.BankUser
            .filter(u => String(u.email).toLowerCase() === emailNorm)
            .map(u => ({ Cid: u.Cid, Cname: u.Cname }));
    }

    // SELECT Cid, Cname, email FROM BankUser WHERE email = ?
    if (q.includes('select cid, cname, email from bankuser where email = ?')) {
        const [email] = params;
        const emailNorm = String(email || '').trim().toLowerCase();
        return db.BankUser
            .filter(u => String(u.email).toLowerCase() === emailNorm)
            .map(u => ({ Cid: u.Cid, Cname: u.Cname, email: u.email }));
    }

    // SELECT Cid, Cname FROM BankUser WHERE Cid <> ? ORDER BY Cid
    if (q.includes('select cid, cname from bankuser where cid <> ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid !== Number(Cid))
            .sort((a, b) => a.Cid - b.Cid)
            .map(u => ({ Cid: u.Cid, Cname: u.Cname }));
    }

    // SELECT Cid, Cname, email FROM BankUser WHERE Cid <> ? ORDER BY Cid
    if (q.includes('select cid, cname, email from bankuser where cid <> ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid !== Number(Cid))
            .sort((a, b) => a.Cid - b.Cid)
            .map(u => ({ Cid: u.Cid, Cname: u.Cname, email: u.email }));
    }

    // INSERT INTO BankTransferLog (...)
    if (like(q, 'insert into banktransferlog')) {
        const [senderCid, receiverCid, senderLabel, receiverLabel, amount, createdAt] = params;
        const id = db.meta.nextTxnId++;
        db.BankTransferLog.push({
            id,
            sender_cid: Number(senderCid),
            receiver_cid: Number(receiverCid),
            sender_label: String(senderLabel || ''),
            receiver_label: String(receiverLabel || ''),
            amount: Number(amount),
            created_at: new Date(createdAt).toISOString()
        });
        await writeFileDb(db);
        return { affectedRows: 1, insertId: id };
    }

    // SELECT ... FROM BankTransferLog WHERE sender_cid = ? OR receiver_cid = ? ORDER BY created_at DESC LIMIT ?
    if (q.includes('from banktransferlog where sender_cid = ? or receiver_cid = ?')) {
        const [senderCid, receiverCid, limit] = params;
        const lim = Number(limit || 20);
        return (db.BankTransferLog || [])
            .filter(t => t.sender_cid === Number(senderCid) || t.receiver_cid === Number(receiverCid))
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .slice(0, lim)
            .map(t => ({
                sender_cid: t.sender_cid,
                receiver_cid: t.receiver_cid,
                sender_label: t.sender_label,
                receiver_label: t.receiver_label,
                amount: t.amount,
                created_at: t.created_at
            }));
    }

    // UPDATE BankUser SET balance = balance - ? WHERE Cid = ?
    if (q.includes('update bankuser set balance = balance - ? where cid = ?')) {
        const [amount, Cid] = params;
        const u = db.BankUser.find(x => x.Cid === Number(Cid));
        if (u) u.balance = Number(u.balance) - Number(amount);
        await writeFileDb(db);
        return { affectedRows: u ? 1 : 0 };
    }

    // UPDATE BankUser SET balance = balance + ? WHERE Cid = ?
    if (q.includes('update bankuser set balance = balance + ? where cid = ?')) {
        const [amount, Cid] = params;
        const u = db.BankUser.find(x => x.Cid === Number(Cid));
        if (u) u.balance = Number(u.balance) + Number(amount);
        await writeFileDb(db);
        return { affectedRows: u ? 1 : 0 };
    }

    // SELECT balance FROM BankUser WHERE Cid = ?
    if (q.includes('select balance from bankuser where cid = ?')) {
        const [Cid] = params;
        return db.BankUser
            .filter(u => u.Cid === Number(Cid))
            .map(u => ({ balance: u.balance }));
    }

    // INSERT INTO BankUserJwt (tokenvalue, Cid, exp) VALUES (?, ?, ?)
    if (like(q, 'insert into bankuserjwt')) {
        const [tokenvalue, Cid, exp] = params;
        const tokenid = db.meta.nextTokenId++;
        db.BankUserJwt.push({
            tokenid,
            tokenvalue: String(tokenvalue),
            Cid: Number(Cid),
            exp: new Date(exp).toISOString()
        });
        await writeFileDb(db);
        return { affectedRows: 1, insertId: tokenid };
    }

    // SELECT * FROM BankUserJwt WHERE tokenvalue = ? AND Cid = ?
    if (q.includes('from bankuserjwt where tokenvalue = ? and cid = ?')) {
        const [tokenvalue, Cid] = params;
        return db.BankUserJwt.filter(
            t => t.tokenvalue === String(tokenvalue) && t.Cid === Number(Cid)
        );
    }

    // DELETE FROM BankUserJwt WHERE tokenid = ?
    if (q.includes('delete from bankuserjwt where tokenid = ?')) {
        const [tokenid] = params;
        const before = db.BankUserJwt.length;
        db.BankUserJwt = db.BankUserJwt.filter(t => t.tokenid !== Number(tokenid));
        await writeFileDb(db);
        return { affectedRows: before - db.BankUserJwt.length };
    }

    const err = new Error(`File DB does not support query: ${sql}`);
    err.code = 'FILE_DB_UNSUPPORTED_QUERY';
    throw err;
}

async function testConnection() {
    if (mode === 'file') {
        await ensureFileDb();
        console.log('✅ File DB enabled (no MySQL required)');
        return true;
    }

    try {
        const conn = await pool.getConnection();
        console.log('✅ Database connected (MySQL)');
        conn.release();
        return true;
    } catch (err) {
        console.error('❌ Database connection failed:', err.message);
        mode = 'file';
        await ensureFileDb();
        console.log('✅ Falling back to File DB (dev mode)');
        return true;
    }
}

async function query(sql, params) {
    if (mode === 'file') {
        return await fileQuery(sql, params);
    }
    try {
        const [rows] = await pool.execute(sql, params);
        return rows;
    } catch (err) {
        console.error('DB query error:', err.message);
        throw err;
    }
}

module.exports = { pool, testConnection, query };
