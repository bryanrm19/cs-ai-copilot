/**
 * Database seed — runs once on startup if the customers table is empty.
 * Inserts 20 realistic customer records with transactions and products.
 */

import { query } from './db.js';

const customers = [
  { full_name: 'Alice Nguyen',      email: 'alice.nguyen@email.com',    phone: '+14155550101', account_number: 'ACC-1001', status: 'active' },
  { full_name: 'Brian Okafor',      email: 'brian.okafor@email.com',    phone: '+14155550102', account_number: 'ACC-1002', status: 'active' },
  { full_name: 'Carmen Ruiz',       email: 'carmen.ruiz@email.com',     phone: '+14155550103', account_number: 'ACC-1003', status: 'active' },
  { full_name: 'David Kim',         email: 'david.kim@email.com',       phone: '+14155550104', account_number: 'ACC-1004', status: 'active' },
  { full_name: 'Elena Petrov',      email: 'elena.petrov@email.com',    phone: '+14155550105', account_number: 'ACC-1005', status: 'suspended' },
  { full_name: 'Frank Torres',      email: 'frank.torres@email.com',    phone: '+14155550106', account_number: 'ACC-1006', status: 'active' },
  { full_name: 'Grace Liu',         email: 'grace.liu@email.com',       phone: '+14155550107', account_number: 'ACC-1007', status: 'active' },
  { full_name: 'Hassan Ali',        email: 'hassan.ali@email.com',      phone: '+14155550108', account_number: 'ACC-1008', status: 'active' },
  { full_name: 'Isabella Rossi',    email: 'isabella.rossi@email.com',  phone: '+14155550109', account_number: 'ACC-1009', status: 'active' },
  { full_name: 'James Walker',      email: 'james.walker@email.com',    phone: '+14155550110', account_number: 'ACC-1010', status: 'active' },
  { full_name: 'Keiko Tanaka',      email: 'keiko.tanaka@email.com',    phone: '+14155550111', account_number: 'ACC-1011', status: 'active' },
  { full_name: 'Luca Ferrari',      email: 'luca.ferrari@email.com',    phone: '+14155550112', account_number: 'ACC-1012', status: 'suspended' },
  { full_name: 'Maria Santos',      email: 'maria.santos@email.com',    phone: '+14155550113', account_number: 'ACC-1013', status: 'active' },
  { full_name: 'Nathan Brooks',     email: 'nathan.brooks@email.com',   phone: '+14155550114', account_number: 'ACC-1014', status: 'active' },
  { full_name: 'Olivia Chen',       email: 'olivia.chen@email.com',     phone: '+14155550115', account_number: 'ACC-1015', status: 'active' },
  { full_name: 'Patrick Mbeki',     email: 'patrick.mbeki@email.com',   phone: '+14155550116', account_number: 'ACC-1016', status: 'active' },
  { full_name: 'Quinn Larson',      email: 'quinn.larson@email.com',    phone: '+14155550117', account_number: 'ACC-1017', status: 'active' },
  { full_name: 'Rachel Ahmed',      email: 'rachel.ahmed@email.com',    phone: '+14155550118', account_number: 'ACC-1018', status: 'active' },
  { full_name: 'Samuel Johansson',  email: 'samuel.johansson@email.com',phone: '+14155550119', account_number: 'ACC-1019', status: 'closed' },
  { full_name: 'Tara Patel',        email: 'tara.patel@email.com',      phone: '+14155550120', account_number: 'ACC-1020', status: 'active' },
];

// Products available in the system
const productCatalog = [
  { product_name: 'Starter Plan',    plan_tier: 'starter' },
  { product_name: 'Pro Plan',        plan_tier: 'pro' },
  { product_name: 'Business Plan',   plan_tier: 'business' },
  { product_name: 'Add-on: Analytics', plan_tier: 'addon' },
  { product_name: 'Add-on: Priority Support', plan_tier: 'addon' },
];

// Generates a date string N days ago
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function dateOnly(isoString) {
  return isoString.slice(0, 10);
}

export async function seedDatabase() {
  const { rows } = await query('SELECT COUNT(*)::int AS count FROM customers');
  if (rows[0].count > 0) {
    console.log('[seed] database already populated, skipping');
    return;
  }

  console.log('[seed] seeding 20 customer records...');

  for (let i = 0; i < customers.length; i++) {
    const c = customers[i];

    // Insert customer
    const { rows: [cust] } = await query(
      `INSERT INTO customers (full_name, email, phone, account_number, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [c.full_name, c.email, c.phone, c.account_number, c.status, daysAgo(365 - i * 10)]
    );
    const customerId = cust.id;

    // Assign 1–2 products
    const mainProduct = productCatalog[i % 3]; // cycle through the 3 base plans
    await query(
      `INSERT INTO customer_products (customer_id, product_name, plan_tier, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [customerId, mainProduct.product_name, mainProduct.plan_tier,
       dateOnly(daysAgo(300 - i * 5)), dateOnly(daysAgo(-65)),
       c.status === 'active' ? 'active' : 'cancelled']
    );

    // Some customers have an add-on too
    if (i % 3 === 0) {
      const addon = productCatalog[3 + (i % 2)];
      await query(
        `INSERT INTO customer_products (customer_id, product_name, plan_tier, start_date, status)
         VALUES ($1, $2, $3, $4, 'active')`,
        [customerId, addon.product_name, addon.plan_tier, dateOnly(daysAgo(120))]
      );
    }

    // Insert 3–6 transactions per customer
    const txTypes = ['renewal', 'purchase', 'refund', 'adjustment'];
    const txCount = 3 + (i % 4);
    for (let t = 0; t < txCount; t++) {
      const type = t === txCount - 1 && i % 5 === 0 ? 'refund' : (t === 0 ? 'purchase' : 'renewal');
      const amount = type === 'refund' ? (9.99 + (i % 4) * 10).toFixed(2)
                   : type === 'purchase' ? (49.00 + (i % 3) * 50).toFixed(2)
                   : (29.00 + (i % 3) * 20).toFixed(2);
      const descriptions = {
        purchase:    `Initial ${mainProduct.product_name} purchase`,
        renewal:     `${mainProduct.product_name} monthly renewal`,
        refund:      `Refund for ${mainProduct.product_name}`,
        adjustment:  `Credit adjustment applied`,
      };
      await query(
        `INSERT INTO transactions (customer_id, type, amount, description, status, created_at)
         VALUES ($1, $2, $3, $4, 'completed', $5)`,
        [customerId, type, amount, descriptions[type], daysAgo(30 * (txCount - t))]
      );
    }
  }

  console.log('[seed] done — 20 customers seeded');
}
