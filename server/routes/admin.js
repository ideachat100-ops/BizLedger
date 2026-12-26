const express = require('express');
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const { JWT_SECRET } = require('../middleware/auth');
const { addAdminClient } = require('../adminEvents');

const router = express.Router();

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'ideachat';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'wansha12345';

function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const queryToken = req.query.token ? String(req.query.token) : null;
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;

  if (!token) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access denied.' });
    }
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session.' });
  }
}

// POST /api/admin/login
router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (String(username || '').trim() !== ADMIN_USERNAME || String(password || '') !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid admin username or password.' });
  }

  const token = jwt.sign({ role: 'admin', username: ADMIN_USERNAME }, JWT_SECRET, {
    expiresIn: '7d'
  });

  res.json({
    token,
    admin: { username: ADMIN_USERNAME }
  });
});

// GET /api/admin/me
router.get('/me', authenticateAdmin, (req, res) => {
  res.json({ admin: { username: req.admin.username } });
});

// GET /api/admin/notifications/stream (Server-Sent Events for real-time notifications)
router.get('/notifications/stream', authenticateAdmin, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  addAdminClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => clearInterval(heartbeat));
});

// GET /api/admin/overview
router.get('/overview', authenticateAdmin, (_req, res) => {
  try {
    const pendingCount = db.prepare("SELECT COUNT(*) AS cnt FROM payment_requests WHERE status = 'pending'").get().cnt;
    const approvedCount = db.prepare("SELECT COUNT(*) AS cnt FROM payment_requests WHERE status = 'approved'").get().cnt;
    const rejectedCount = db.prepare("SELECT COUNT(*) AS cnt FROM payment_requests WHERE status = 'rejected'").get().cnt;
    const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
    const activeSubs = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE subscription_status = 'active'").get().cnt;

    const payments = db.prepare(`
      SELECT
        pr.*,
        u.full_name,
        u.email,
        u.business_name,
        u.business_category,
        u.subscription_status,
        u.subscription_expires_at
      FROM payment_requests pr
      JOIN users u ON u.id = pr.user_id
      ORDER BY
        CASE pr.status WHEN 'pending' THEN 0 ELSE 1 END,
        pr.id DESC
    `).all();

    res.json({
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
        totalUsers,
        activeSubs
      },
      payments
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

// POST /api/admin/payments/:id/approve
router.post('/payments/:id/approve', authenticateAdmin, (req, res) => {
  try {
    const requestId = Number(req.params.id);
    const { adminNote = '' } = req.body || {};

    const pr = db.prepare('SELECT * FROM payment_requests WHERE id = ?').get(requestId);
    if (!pr) {
      return res.status(404).json({ error: 'Payment request not found.' });
    }

    const now = new Date();
    const expires = new Date(now);
    expires.setMonth(expires.getMonth() + Number(pr.duration_months || 3));

    db.prepare(`
      UPDATE payment_requests
      SET status = 'approved', admin_note = ?, reviewed_at = ?
      WHERE id = ?
    `).run(String(adminNote).trim(), now.toISOString(), requestId);

    db.prepare(`
      UPDATE users
      SET subscription_status = 'active',
          subscription_plan = ?,
          subscription_payment_method = 'bank_slip',
          subscription_started_at = ?,
          subscription_expires_at = ?
      WHERE id = ?
    `).run(pr.plan_id, now.toISOString(), expires.toISOString(), pr.user_id);

    const updated = db.prepare(`
      SELECT
        pr.*,
        u.full_name,
        u.email,
        u.business_name,
        u.business_category,
        u.subscription_status,
        u.subscription_expires_at
      FROM payment_requests pr
      JOIN users u ON u.id = pr.user_id
      WHERE pr.id = ?
    `).get(requestId);

    res.json({
      message: 'Payment approved and user subscription activated.',
      payment: updated
    });
  } catch (err) {
    console.error('Approve payment error:', err);
    res.status(500).json({ error: 'Failed to approve payment.' });
  }
});

// POST /api/admin/payments/:id/reject
router.post('/payments/:id/reject', authenticateAdmin, (req, res) => {
  try {
    const requestId = Number(req.params.id);
    const { adminNote = 'Payment slip could not be verified. Please upload a clear slip.' } = req.body || {};

    const pr = db.prepare('SELECT * FROM payment_requests WHERE id = ?').get(requestId);
    if (!pr) {
      return res.status(404).json({ error: 'Payment request not found.' });
    }

    const now = new Date();
    db.prepare(`
      UPDATE payment_requests
      SET status = 'rejected', admin_note = ?, reviewed_at = ?
      WHERE id = ?
    `).run(String(adminNote).trim(), now.toISOString(), requestId);

    const updated = db.prepare(`
      SELECT
        pr.*,
        u.full_name,
        u.email,
        u.business_name,
        u.business_category,
        u.subscription_status,
        u.subscription_expires_at
      FROM payment_requests pr
      JOIN users u ON u.id = pr.user_id
      WHERE pr.id = ?
    `).get(requestId);

    res.json({
      message: 'Payment request rejected.',
      payment: updated
    });
  } catch (err) {
    console.error('Reject payment error:', err);
    res.status(500).json({ error: 'Failed to reject payment.' });
  }
});

module.exports = router;
