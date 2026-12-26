const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { db } = require('../db');
const { authenticate, requireActiveSubscription } = require('../middleware/auth');

const router = express.Router();

const isVercel = Boolean(process.env.VERCEL);
const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'bills');
if (!isVercel && !fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = isVercel
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf'].includes(ext) ? ext : '.jpg';
        const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
        cb(null, unique);
      }
    });

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WebP) or PDF bills are allowed.'));
    }
  }
});

router.use(authenticate);

function getProjectWithTotals(projectId, userId) {
  const project = db.prepare(`
    SELECT
      p.*,
      COALESCE((SELECT SUM(e.price) FROM expenses e WHERE e.project_id = p.id), 0) AS total_expenses,
      COALESCE((SELECT COUNT(*) FROM expenses e WHERE e.project_id = p.id), 0) AS expense_count,
      COALESCE((SELECT SUM(s.total_amount) FROM sales s WHERE s.project_id = p.id), 0) AS total_sales,
      COALESCE((SELECT COUNT(*) FROM sales s WHERE s.project_id = p.id), 0) AS sale_count
    FROM projects p
    WHERE p.id = ? AND p.user_id = ?
  `).get(projectId, userId);

  if (!project) return null;
  project.profit = Number(project.total_sales) - Number(project.total_expenses);
  return project;
}

// GET /api/projects
router.get('/', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT
        p.*,
        COALESCE((SELECT SUM(e.price) FROM expenses e WHERE e.project_id = p.id), 0) AS total_expenses,
        COALESCE((SELECT COUNT(*) FROM expenses e WHERE e.project_id = p.id), 0) AS expense_count,
        COALESCE((SELECT SUM(s.total_amount) FROM sales s WHERE s.project_id = p.id), 0) AS total_sales,
        COALESCE((SELECT COUNT(*) FROM sales s WHERE s.project_id = p.id), 0) AS sale_count
      FROM projects p
      WHERE p.user_id = ?
      ORDER BY p.project_date DESC, p.id DESC
    `).all(req.user.id);

    let totalExpenses = 0;
    let totalSales = 0;
    let activeCount = 0;
    let finishedCount = 0;

    const projects = rows.map((p) => {
      const exp = Number(p.total_expenses) || 0;
      const sal = Number(p.total_sales) || 0;
      totalExpenses += exp;
      totalSales += sal;
      if (p.status === 'finished') finishedCount += 1;
      else activeCount += 1;

      return {
        ...p,
        total_expenses: exp,
        total_sales: sal,
        profit: sal - exp
      };
    });

    res.json({
      summary: {
        total_projects: projects.length,
        active_projects: activeCount,
        finished_projects: finishedCount,
        total_expenses: totalExpenses,
        total_sales: totalSales,
        total_profit: totalSales - totalExpenses
      },
      projects
    });
  } catch (err) {
    console.error('List projects error:', err);
    res.status(500).json({ error: 'Failed to fetch projects.' });
  }
});

// POST /api/projects
router.post('/', requireActiveSubscription, (req, res) => {
  try {
    const { name, projectDate, notes = '' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Project name is required.' });
    }
    if (!projectDate || !String(projectDate).trim()) {
      return res.status(400).json({ error: 'Project date is required.' });
    }

    const result = db.prepare(`
      INSERT INTO projects (user_id, name, project_date, notes, status)
      VALUES (?, ?, ?, ?, 'active')
    `).run(req.user.id, String(name).trim(), String(projectDate).trim(), String(notes).trim());

    const project = getProjectWithTotals(result.lastInsertRowid, req.user.id);
    res.status(201).json({ project });
  } catch (err) {
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

// GET /api/projects/:id
router.get('/:id', (req, res) => {
  try {
    const project = getProjectWithTotals(Number(req.params.id), req.user.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const expenses = db.prepare(`
      SELECT * FROM expenses
      WHERE project_id = ? AND user_id = ?
      ORDER BY expense_date DESC, id DESC
    `).all(project.id, req.user.id);

    const sales = db.prepare(`
      SELECT * FROM sales
      WHERE project_id = ? AND user_id = ?
      ORDER BY sale_date DESC, id DESC
    `).all(project.id, req.user.id);

    res.json({ project, expenses, sales });
  } catch (err) {
    console.error('Get project detail error:', err);
    res.status(500).json({ error: 'Failed to fetch project details.' });
  }
});

// PATCH /api/projects/:id/finish
router.patch('/:id/finish', (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    db.prepare(`
      UPDATE projects
      SET status = 'finished', finished_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(projectId, req.user.id);

    const project = getProjectWithTotals(projectId, req.user.id);
    res.json({ project });
  } catch (err) {
    console.error('Finish project error:', err);
    res.status(500).json({ error: 'Failed to finish project.' });
  }
});

// PATCH /api/projects/:id/reopen
router.patch('/:id/reopen', (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    db.prepare(`
      UPDATE projects
      SET status = 'active', finished_at = NULL
      WHERE id = ? AND user_id = ?
    `).run(projectId, req.user.id);

    const project = getProjectWithTotals(projectId, req.user.id);
    res.json({ project });
  } catch (err) {
    console.error('Reopen project error:', err);
    res.status(500).json({ error: 'Failed to reopen project.' });
  }
});

// DELETE /api/projects/:id
router.delete('/:id', (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const photos = db.prepare('SELECT bill_photo_url FROM expenses WHERE project_id = ? AND bill_photo_url IS NOT NULL').all(projectId);
    for (const row of photos) {
      if (row.bill_photo_url && row.bill_photo_url.startsWith('/uploads/')) {
        const filePath = path.join(__dirname, '..', '..', row.bill_photo_url.replace(/^\//, ''));
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    }

    db.prepare('DELETE FROM projects WHERE id = ? AND user_id = ?').run(projectId, req.user.id);
    res.json({ message: 'Project deleted.' });
  } catch (err) {
    console.error('Delete project error:', err);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// POST /api/projects/:id/expenses
router.post('/:id/expenses', requireActiveSubscription, (req, res) => {
  upload.single('billPhoto')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Invalid bill photo upload.' });
    }

    try {
      const projectId = Number(req.params.id);
      const project = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id);
      if (!project) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        return res.status(404).json({ error: 'Project not found.' });
      }

      const { title, price, notes = '', expenseDate } = req.body || {};
      const parsedPrice = Number(price);

      if (!title || !String(title).trim()) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'Expense title is required.' });
      }

      if (price === undefined || price === '' || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
        if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'A valid expense price greater than 0 is required.' });
      }

      const billPhotoUrl = req.file
        ? isVercel
          ? `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`
          : `/uploads/bills/${req.file.filename}`
        : null;
      const dateStr = expenseDate && String(expenseDate).trim()
        ? String(expenseDate).trim()
        : new Date().toISOString().slice(0, 10);

      const result = db.prepare(`
        INSERT INTO expenses (project_id, user_id, title, price, bill_photo_url, notes, expense_date)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        projectId,
        req.user.id,
        String(title).trim(),
        parsedPrice,
        billPhotoUrl,
        String(notes).trim(),
        dateStr
      );

      const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(result.lastInsertRowid);
      const updatedProject = getProjectWithTotals(projectId, req.user.id);

      res.status(201).json({ expense, project: updatedProject });
    } catch (err) {
      console.error('Add expense error:', err);
      res.status(500).json({ error: 'Failed to add expense.' });
    }
  });
});

// DELETE /api/projects/:id/expenses/:expenseId
router.delete('/:id/expenses/:expenseId', (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const expenseId = Number(req.params.expenseId);

    const existing = db.prepare(
      'SELECT * FROM expenses WHERE id = ? AND project_id = ? AND user_id = ?'
    ).get(expenseId, projectId, req.user.id);

    if (!existing) {
      return res.status(404).json({ error: 'Expense not found.' });
    }

    if (existing.bill_photo_url && existing.bill_photo_url.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, '..', '..', existing.bill_photo_url.replace(/^\//, ''));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    db.prepare('DELETE FROM expenses WHERE id = ? AND user_id = ?').run(expenseId, req.user.id);
    const updatedProject = getProjectWithTotals(projectId, req.user.id);
    res.json({ message: 'Expense deleted.', project: updatedProject });
  } catch (err) {
    console.error('Delete expense error:', err);
    res.status(500).json({ error: 'Failed to delete expense.' });
  }
});

// POST /api/projects/:id/sales
router.post('/:id/sales', requireActiveSubscription, (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const project = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id);
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    const {
      customerName,
      customerPhone = '',
      itemTitle,
      quantity = 1,
      unit = 'kg',
      unitPrice,
      totalAmount,
      paymentMethod = 'Cash',
      notes = '',
      saleDate
    } = req.body || {};

    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({ error: 'Customer name is required for the sales bill.' });
    }
    if (!itemTitle || !String(itemTitle).trim()) {
      return res.status(400).json({ error: 'Item / sale description is required.' });
    }

    const parsedQty = Number(quantity) > 0 ? Number(quantity) : 1;
    let parsedUnitPrice = Number(unitPrice);
    let parsedTotal = Number(totalAmount);

    if (!Number.isNaN(parsedUnitPrice) && parsedUnitPrice > 0) {
      parsedTotal = Number((parsedQty * parsedUnitPrice).toFixed(2));
    } else if (!Number.isNaN(parsedTotal) && parsedTotal > 0) {
      parsedUnitPrice = Number((parsedTotal / parsedQty).toFixed(2));
    } else {
      return res.status(400).json({ error: 'Please provide a valid unit price or total sale amount.' });
    }

    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM sales WHERE user_id = ?').get(req.user.id);
    const seq = String((countRow?.cnt || 0) + 1).padStart(4, '0');
    const year = new Date().getFullYear();
    const invoiceNumber = `INV-${year}-${seq}`;

    const dateStr = saleDate && String(saleDate).trim()
      ? String(saleDate).trim()
      : new Date().toISOString().slice(0, 10);

    const result = db.prepare(`
      INSERT INTO sales (
        project_id, user_id, invoice_number, customer_name, customer_phone,
        item_title, quantity, unit, unit_price, total_amount, payment_method, notes, sale_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      projectId,
      req.user.id,
      invoiceNumber,
      String(customerName).trim(),
      String(customerPhone).trim(),
      String(itemTitle).trim(),
      parsedQty,
      String(unit).trim() || 'units',
      parsedUnitPrice,
      parsedTotal,
      String(paymentMethod).trim() || 'Cash',
      String(notes).trim(),
      dateStr
    );

    const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(result.lastInsertRowid);
    const updatedProject = getProjectWithTotals(projectId, req.user.id);

    res.status(201).json({ sale, project: updatedProject });
  } catch (err) {
    console.error('Add sale error:', err);
    res.status(500).json({ error: 'Failed to add sale.' });
  }
});

// DELETE /api/projects/:id/sales/:saleId
router.delete('/:id/sales/:saleId', (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const saleId = Number(req.params.saleId);

    const existing = db.prepare(
      'SELECT id FROM sales WHERE id = ? AND project_id = ? AND user_id = ?'
    ).get(saleId, projectId, req.user.id);

    if (!existing) {
      return res.status(404).json({ error: 'Sale record not found.' });
    }

    db.prepare('DELETE FROM sales WHERE id = ? AND user_id = ?').run(saleId, req.user.id);
    const updatedProject = getProjectWithTotals(projectId, req.user.id);
    res.json({ message: 'Sale deleted.', project: updatedProject });
  } catch (err) {
    console.error('Delete sale error:', err);
    res.status(500).json({ error: 'Failed to delete sale.' });
  }
});

module.exports = router;
