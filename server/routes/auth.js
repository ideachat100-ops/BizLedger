const express = require('express');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { db, sanitizeUser } = require('../db');
const { signToken, authenticate } = require('../middleware/auth');
const { notifyAdmins } = require('../adminEvents');

const router = express.Router();

const isVercel = Boolean(process.env.VERCEL);
const slipDir = path.join(__dirname, '..', '..', 'uploads', 'slips');
if (!isVercel && !fs.existsSync(slipDir)) {
  fs.mkdirSync(slipDir, { recursive: true });
}

const slipStorage = isVercel
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, slipDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf'].includes(ext) ? ext : '.jpg';
        cb(null, `slip-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
      }
    });

const uploadSlip = multer({
  storage: slipStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WebP) or PDF payment slips are allowed.'));
    }
  }
});

const SUBSCRIPTION_PLANS = {
  '3m': {
    id: '3m',
    label: '3 Months Plan',
    durationMonths: 3,
    amount: 6000
  },
  '6m': {
    id: '6m',
    label: '6 Months Plan',
    durationMonths: 6,
    amount: 11000
  },
  '1y': {
    id: '1y',
    label: '1 Year Plan',
    durationMonths: 12,
    amount: 20000
  }
};

function getLatestPaymentRequest(userId) {
  return (
    db
      .prepare('SELECT * FROM payment_requests WHERE user_id = ? ORDER BY id DESC LIMIT 1')
      .get(userId) || null
  );
}

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const {
      fullName,
      email,
      password,
      businessName,
      businessCategory,
      businessPhone = '',
      businessAddress = ''
    } = req.body || {};

    if (!fullName || !email || !password || !businessName || !businessCategory) {
      return res.status(400).json({
        error: 'Full name, email, password, business name, and business category are required.'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(String(password), 10);
    const stmt = db.prepare(`
      INSERT INTO users (
        full_name, email, password_hash, business_name, business_category,
        business_phone, business_address, subscription_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'inactive')
    `);

    const result = stmt.run(
      String(fullName).trim(),
      normalizedEmail,
      passwordHash,
      String(businessName).trim(),
      String(businessCategory).trim(),
      String(businessPhone).trim(),
      String(businessAddress).trim()
    );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    const token = signToken(user.id);

    res.status(201).json({
      token,
      user: { ...sanitizeUser(user), latest_payment_request: null }
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user.id);
    res.json({
      token,
      user: {
        ...sanitizeUser(user),
        latest_payment_request: getLatestPaymentRequest(user.id)
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({
    user: {
      ...req.user,
      latest_payment_request: getLatestPaymentRequest(req.user.id)
    }
  });
});

// PUT /api/auth/profile
router.put('/profile', authenticate, (req, res) => {
  try {
    const {
      fullName,
      businessName,
      businessCategory,
      businessPhone = '',
      businessAddress = '',
      currency = 'Rs.'
    } = req.body || {};

    if (!fullName || !businessName || !businessCategory) {
      return res.status(400).json({ error: 'Name, business name, and category are required.' });
    }

    db.prepare(`
      UPDATE users
      SET full_name = ?, business_name = ?, business_category = ?,
          business_phone = ?, business_address = ?, currency = ?
      WHERE id = ?
    `).run(
      String(fullName).trim(),
      String(businessName).trim(),
      String(businessCategory).trim(),
      String(businessPhone).trim(),
      String(businessAddress).trim(),
      String(currency).trim() || 'Rs.',
      req.user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({
      user: {
        ...sanitizeUser(updated),
        latest_payment_request: getLatestPaymentRequest(req.user.id)
      }
    });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update business profile.' });
  }
});

// PUT /api/auth/password
router.put('/password', authenticate, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    if (!bcrypt.compareSync(String(currentPassword), req.rawUser.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = bcrypt.hashSync(String(newPassword), 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id);

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Password change error:', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

// GET /api/auth/subscription/requests
router.get('/subscription/requests', authenticate, (req, res) => {
  try {
    const requests = db
      .prepare('SELECT * FROM payment_requests WHERE user_id = ? ORDER BY id DESC')
      .all(req.user.id);
    res.json({ requests });
  } catch (err) {
    console.error('Fetch payment requests error:', err);
    res.status(500).json({ error: 'Failed to load payment history.' });
  }
});

// POST /api/auth/subscription/submit-payment
router.post('/subscription/submit-payment', authenticate, (req, res) => {
  uploadSlip.single('paymentSlip')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Invalid payment slip upload.' });
    }

    try {
      const { planId, notes = '' } = req.body || {};
      const plan = SUBSCRIPTION_PLANS[planId];

      if (!plan) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'Please select a valid plan duration (3 Months, 6 Months, or 1 Year).' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'Please upload your payment slip image or PDF.' });
      }

      const slipUrl = isVercel
        ? `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`
        : `/uploads/slips/${req.file.filename}`;

      const result = db.prepare(`
        INSERT INTO payment_requests (user_id, plan_id, plan_label, duration_months, amount, slip_url, notes, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(
        req.user.id,
        plan.id,
        plan.label,
        plan.durationMonths,
        plan.amount,
        slipUrl,
        String(notes).trim()
      );

      const paymentRequest = db.prepare(`
        SELECT
          pr.*,
          u.full_name,
          u.email,
          u.business_name,
          u.business_category
        FROM payment_requests pr
        JOIN users u ON u.id = pr.user_id
        WHERE pr.id = ?
      `).get(result.lastInsertRowid);

      // Broadcast real-time notification to connected Admin dashboards
      notifyAdmins('new_payment', {
        id: paymentRequest.id,
        business_name: paymentRequest.business_name,
        full_name: paymentRequest.full_name,
        plan_label: paymentRequest.plan_label,
        amount: paymentRequest.amount,
        created_at: paymentRequest.created_at,
        payment: paymentRequest
      });

      const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

      res.status(201).json({
        message: 'Payment slip submitted! Waiting for admin approval.',
        paymentRequest,
        user: {
          ...sanitizeUser(updatedUser),
          latest_payment_request: paymentRequest
        }
      });
    } catch (err) {
      console.error('Submit payment slip error:', err);
      res.status(500).json({ error: 'Failed to submit payment slip.' });
    }
  });
});

module.exports = router;
