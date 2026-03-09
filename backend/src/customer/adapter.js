/**
 * Customer DB adapter.
 *
 * This module is the single point of contact for customer data. If you later
 * need to swap Postgres for a REST API or another data source, only this file
 * needs to change.
 */

import { query } from '../config/db.js';

/**
 * Look up a customer by phone number (E.164 format).
 * Returns null if not found.
 */
export async function lookupCustomerByPhone(phone) {
  if (!phone) return null;
  const result = await query(
    `SELECT c.*,
       json_agg(cp ORDER BY cp.start_date DESC) FILTER (WHERE cp.id IS NOT NULL) AS products
     FROM customers c
     LEFT JOIN customer_products cp ON cp.customer_id = c.id AND cp.status = 'active'
     WHERE c.phone = $1
     GROUP BY c.id
     LIMIT 1`,
    [phone]
  );
  return result.rows[0] || null;
}

/**
 * Search customers by phone, email, and/or account number.
 * Accepts an object with any combination of: { phone, email, accountNumber }
 * Returns up to 10 matching customers. All provided fields are OR'd together.
 */
export async function searchCustomers(criteria) {
  const conditions = [];
  const params = [];
  let paramIndex = 1;

  if (criteria.phone) {
    conditions.push(`phone ILIKE $${paramIndex++}`);
    params.push(`%${criteria.phone}%`);
  }

  if (criteria.email) {
    conditions.push(`email ILIKE $${paramIndex++}`);
    params.push(`%${criteria.email}%`);
  }

  if (criteria.accountNumber) {
    // Match by comparing only the digit portions of both the input and the stored
    // account number. This allows "1004" and "AC-1004" to match "ACC-1004" while
    // preventing substring false-positives like "100" matching "ACC-1002".
    const digits = criteria.accountNumber.replace(/[^0-9]/g, '');
    if (digits.length > 0) {
      conditions.push(`regexp_replace(account_number, '[^0-9]', '', 'g') = $${paramIndex++}`);
      params.push(digits);
    }
  }

  if (conditions.length === 0) {
    return [];
  }

  const result = await query(
    `SELECT id, full_name, email, phone, account_number, status, created_at
     FROM customers
     WHERE ${conditions.join(' OR ')}
     LIMIT 10`,
    params
  );
  return result.rows;
}

/**
 * Get full customer profile by ID, including recent transactions and active products.
 */
export async function getCustomerById(customerId) {
  const [custResult, txResult, prodResult, histResult] = await Promise.all([
    query('SELECT * FROM customers WHERE id = $1', [customerId]),
    query(
      'SELECT * FROM transactions WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20',
      [customerId]
    ),
    query(
      "SELECT * FROM customer_products WHERE customer_id = $1 AND status = 'active'",
      [customerId]
    ),
    query(
      'SELECT id, started_at, ended_at, summary, topics FROM interaction_history WHERE customer_id = $1 ORDER BY started_at DESC LIMIT 5',
      [customerId]
    ),
  ]);

  const customer = custResult.rows[0];
  if (!customer) return null;

  return {
    ...customer,
    transactions: txResult.rows,
    products: prodResult.rows,
    recentInteractions: histResult.rows,
  };
}

/**
 * List all customers with pagination, sorted by name.
 * Returns { rows, total } for the frontend to render pagination.
 */
export async function listCustomers(page = 1, limit = 20) {
  const offset = (page - 1) * limit;
  const [dataResult, countResult] = await Promise.all([
    query(
      `SELECT id, full_name, email, phone, account_number, status, created_at
       FROM customers
       ORDER BY full_name ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
    query('SELECT COUNT(*)::int AS total FROM customers'),
  ]);
  return { rows: dataResult.rows, total: countResult.rows[0].total };
}

/**
 * Update scalar fields on a customer record.
 * Allowed fields: email, phone, status.
 */
export async function updateCustomer(customerId, fields) {
  const allowed = ['email', 'phone', 'status'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
  if (!updates.length) return null;

  const setClauses = updates.map(([k], i) => `${k} = $${i + 2}`).join(', ');
  const values = [customerId, ...updates.map(([, v]) => v)];

  const result = await query(
    `UPDATE customers SET ${setClauses} WHERE id = $1 RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

/**
 * Update a customer's product record.
 * Allowed fields: plan_tier, status.
 */
export async function updateCustomerProduct(customerId, productId, fields) {
  const allowed = ['plan_tier', 'status'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
  if (!updates.length) return null;

  const setClauses = updates.map(([k], i) => `${k} = $${i + 3}`).join(', ');
  const values = [customerId, productId, ...updates.map(([, v]) => v)];

  const result = await query(
    `UPDATE customer_products SET ${setClauses} WHERE customer_id = $1 AND id = $2 RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

/**
 * Query transactions/records relevant to specific entities mentioned in the call.
 * Used by the AI topic detection pipeline.
 */
export async function getTransactionsForTopics(customerId, entities) {
  if (!entities || entities.length === 0) {
    // Return last 5 transactions as default context
    const result = await query(
      'SELECT * FROM transactions WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 5',
      [customerId]
    );
    return result.rows;
  }

  // Build a loose full-text search across description field for any entity match
  const conditions = entities.map((_, i) => `description ILIKE $${i + 2}`);
  const params = [customerId, ...entities.map((e) => `%${e}%`)];

  const result = await query(
    `SELECT * FROM transactions
     WHERE customer_id = $1 AND (${conditions.join(' OR ')})
     ORDER BY created_at DESC
     LIMIT 10`,
    params
  );

  // Fall back to recent transactions if nothing matches
  if (result.rows.length === 0) {
    const fallback = await query(
      'SELECT * FROM transactions WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 5',
      [customerId]
    );
    return fallback.rows;
  }

  return result.rows;
}
