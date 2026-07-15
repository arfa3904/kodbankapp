// Banking routes. For now only check-balance is implemented (tutor: only option 1 works).

const express = require('express');
const { query } = require('../db');
const verifyToken = require('../middleware/verifyToken');
const router = express.Router();

function looksLikeToken(value) {
    const s = String(value || '').trim();
    if (!s) return false;
    if (s.length > 80 && /^[A-Za-z0-9\-_.]+$/.test(s)) return true;
    if (s.split('.').length === 3 && /^[A-Za-z0-9\-_.]+$/.test(s)) return true;
    return false;
}

function safeRecipientLabel(row, receiverInput) {
    const name = String(row?.Cname || '').trim();
    if (name && !looksLikeToken(name)) return name;
    const byInput = String(receiverInput || '').trim();
    if (byInput && byInput.includes('@')) return byInput;
    return 'Account #' + Number(row?.Cid || 0);
}

// A row is a usable recipient only if it has a real email address and a name
// that isn't itself a token. This excludes the corrupted legacy records.
function isUsableRecipient(row) {
    const email = String(row?.email || '').trim();
    const name = String(row?.Cname || '').trim();
    return email.includes('@') && !looksLikeToken(name);
}

function maskEmail(email) {
    const e = String(email || '').trim();
    if (!e.includes('@')) return '';
    const parts = e.split('@');
    const name = parts[0];
    const domain = parts[1];
    if (name.length <= 2) return name[0] + '*@' + domain;
    return name.slice(0, 2) + '***@' + domain;
}

// GET /check-balance - protected; JWT validated by middleware; return balance from BankUser
router.get('/check-balance', verifyToken, async (req, res) => {
    try {
        const Cid = req.Cid;
        const rows = await query('SELECT Cname, balance FROM BankUser WHERE Cid = ?', [Cid]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Account not found.' });
        }
        res.json({
            success: true,
            balance: parseFloat(rows[0].balance),
            customer_name: rows[0].Cname
        });
    } catch (err) {
        console.error('Check balance error:', err.message);
        res.status(500).json({ success: false, message: 'Failed to fetch balance.' });
    }
});

// GET /receivers - list possible transfer recipients (excluding current account)
router.get('/receivers', verifyToken, async (req, res) => {
    try {
        const Cid = req.Cid;
        const rows = await query(
            'SELECT Cid, Cname, email FROM BankUser WHERE Cid <> ? ORDER BY Cid',
            [Cid]
        );
        res.json({
            success: true,
            receivers: rows
                // Skip corrupted legacy rows (a broken registration once stored a
                // JWT as the name and a date string as the email). Only surface
                // accounts a user can meaningfully recognise and transfer to.
                .filter(isUsableRecipient)
                .map(r => ({
                    Cid: Number(r.Cid),
                    Cname: safeRecipientLabel(r, ''),
                    email: String(r.email || '').trim(),
                    email_hint: maskEmail(r.email),
                    raw_name: r.Cname
                }))
        });
    } catch (err) {
        console.error('Receivers list error:', err.message);
        res.status(500).json({ success: false, message: 'Failed to load recipients.' });
    }
});

// POST /transfer - Transfer money to another account (Protected)
router.post('/transfer', verifyToken, async (req, res) => {
    try {
        const sender_id = req.Cid;
        const { receiver_id, receiver_email, amount } = req.body;

        if ((receiver_id == null && !receiver_email) || amount == null) {
            return res.status(400).json({ success: false, message: 'Receiver (ID or email) and amount are required.' });
        }

        const transferAmount = parseFloat(amount);
        if (isNaN(transferAmount) || transferAmount <= 0) {
            return res.status(400).json({ success: false, message: 'Amount must be a positive number.' });
        }

        let receiverRows = [];
        let receiverId = null;
        const receiverIdRaw = receiver_id == null ? '' : String(receiver_id).trim();
        const receiverEmailRaw = receiver_email ? String(receiver_email).trim() : '';
        const isNumericId = /^[0-9]+$/.test(receiverIdRaw);

        if (isNumericId) {
            receiverId = parseInt(receiverIdRaw, 10);
            if (!Number.isInteger(receiverId) || receiverId <= 0) {
                return res.status(400).json({ success: false, message: 'Receiver account ID is invalid.' });
            }
            receiverRows = await query('SELECT Cid, Cname, email FROM BankUser WHERE Cid = ?', [receiverId]);
        } else {
            const emailToLookup = receiverEmailRaw || receiverIdRaw;
            if (!emailToLookup) {
                return res.status(400).json({ success: false, message: 'Enter a valid receiver account ID or email.' });
            }
            receiverRows = await query('SELECT Cid, Cname, email FROM BankUser WHERE email = ?', [emailToLookup]);
            if (receiverRows.length > 0) {
                receiverId = parseInt(receiverRows[0].Cid, 10);
            }
        }

        const senderRows = await query('SELECT balance, Cname FROM BankUser WHERE Cid = ?', [sender_id]);
        if (senderRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Sender account not found.' });
        }
        const senderBalance = parseFloat(senderRows[0].balance);
        if (senderBalance < transferAmount) {
            return res.status(400).json({ success: false, message: 'Insufficient balance.' });
        }

        if (receiverRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Receiver account not found. Enter a valid account ID or email.' });
        }

        if (sender_id === receiverId) {
            return res.status(400).json({ success: false, message: 'Cannot transfer to yourself.' });
        }

        const receiverLabel = safeRecipientLabel(receiverRows[0], receiverEmailRaw || receiverIdRaw);
        const senderLabel = safeRecipientLabel({ Cid: sender_id, Cname: senderRows[0].Cname }, '');
        await query('UPDATE BankUser SET balance = balance - ? WHERE Cid = ?', [transferAmount, sender_id]);
        await query('UPDATE BankUser SET balance = balance + ? WHERE Cid = ?', [transferAmount, receiverId]);
        try {
            await query(
                'INSERT INTO BankTransferLog (sender_cid, receiver_cid, sender_label, receiver_label, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [sender_id, receiverId, senderLabel, receiverLabel, transferAmount, new Date().toISOString()]
            );
        } catch (txErr) {
            console.warn('Transfer log insert failed:', txErr.message);
        }

        const [updated] = await query('SELECT balance FROM BankUser WHERE Cid = ?', [sender_id]);
        res.json({
            success: true,
            message: 'Transfer successful.',
            transfer_amount: transferAmount,
            new_balance: parseFloat(updated.balance),
            receiver_name: receiverLabel,
            receiver_id: receiverId
        });
    } catch (err) {
        console.error('Transfer error:', err.message);
        res.status(500).json({ success: false, message: 'Transfer failed.' });
    }
});

// GET /transactions - last transfers for current user
router.get('/transactions', verifyToken, async (req, res) => {
    try {
        const Cid = req.Cid;
        const rows = (await query(
            'SELECT sender_cid, receiver_cid, sender_label, receiver_label, amount, created_at FROM BankTransferLog WHERE sender_cid = ? OR receiver_cid = ? ORDER BY created_at DESC LIMIT ?',
            [Cid, Cid, 20]
        )) || [];
        const txns = rows.map(row => {
            const isDebit = Number(row.sender_cid) === Number(Cid);
            return {
                type: isDebit ? 'debit' : 'credit',
                amount: Number(row.amount),
                counterparty: isDebit ? row.receiver_label : row.sender_label,
                created_at: row.created_at
            };
        });
        res.json({ success: true, transactions: txns });
    } catch (err) {
        console.error('Transactions fetch error:', err.message);
        res.status(500).json({ success: false, message: 'Failed to load transactions.' });
    }
});

module.exports = router;
