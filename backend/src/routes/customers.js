import { Router } from 'express';
import { searchCustomers, getCustomerById, listCustomers, updateCustomer, updateCustomerProduct } from '../customer/adapter.js';

export const customersRouter = Router();

// GET /api/customers?page=1&limit=20  — paginated list
customersRouter.get('/', async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
  const result = await listCustomers(page, limit);
  res.json(result);
});

// GET /api/customers/search?q=...  — search by email/account/phone
customersRouter.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);
  // Search across all fields: email, account number, and phone
  const results = await searchCustomers({ email: q, accountNumber: q, phone: q });
  res.json(results);
});

// GET /api/customers/:id  — full profile
customersRouter.get('/:id', async (req, res) => {
  const customer = await getCustomerById(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });
  res.json(customer);
});

// PATCH /api/customers/:id  — update customer fields (email, phone, status)
customersRouter.patch('/:id', async (req, res) => {
  const { field, newValue } = req.body;
  if (!field || newValue === undefined || newValue === null) {
    return res.status(400).json({ error: 'field and newValue are required' });
  }
  try {
    const result = await updateCustomer(req.params.id, { [field]: newValue });
    if (!result) return res.status(404).json({ error: 'Customer not found or field not allowed' });
    res.json({ ok: true, customer: result });
  } catch (err) {
    console.error('[customers] update error', err);
    res.status(500).json({ error: 'Update failed' });
  }
});

// PATCH /api/customers/:id/products/:productId  — update product fields (plan_tier, status)
customersRouter.patch('/:id/products/:productId', async (req, res) => {
  const { field, newValue } = req.body;
  if (!field || newValue === undefined || newValue === null) {
    return res.status(400).json({ error: 'field and newValue are required' });
  }
  try {
    const result = await updateCustomerProduct(req.params.id, req.params.productId, { [field]: newValue });
    if (!result) return res.status(404).json({ error: 'Product not found or field not allowed' });
    res.json({ ok: true, product: result });
  } catch (err) {
    console.error('[customers] product update error', err);
    res.status(500).json({ error: 'Update failed' });
  }
});
