/**
 * ActionPanel
 *
 * Displays the output of the real-time action detector. Three possible states:
 *
 *  1. queryResult   — a query was automatically run; show the data inline.
 *  2. pendingUpdate — a proposed record change is waiting for agent confirmation.
 *  3. updateResult  — success or failure message after a confirmed update.
 *
 * The panel is hidden when all three are null.
 */

import React from 'react';

const s = {
  panel: {
    background: '#0f172a',
    borderTop: '2px solid #1e3a5f',
    padding: '10px 14px',
    flexShrink: 0,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#38bdf8',
  },
  dismissBtn: {
    background: 'transparent',
    border: 'none',
    color: '#475569',
    fontSize: 16,
    cursor: 'pointer',
    lineHeight: 1,
    padding: '0 2px',
  },

  // ── Query result ────────────────────────────────────────────────────────────
  queryTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: '#f1f5f9',
    marginBottom: 6,
  },
  tableWrap: {
    maxHeight: 180,
    overflowY: 'auto',
  },
  row: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 12,
    color: '#cbd5e1',
    padding: '4px 0',
    borderBottom: '1px solid #1e293b',
  },
  kvRow: {
    display: 'flex',
    gap: 8,
    fontSize: 12,
    padding: '3px 0',
    borderBottom: '1px solid #1e293b',
  },
  kvKey: { color: '#64748b', minWidth: 110 },
  kvVal: { color: '#f1f5f9' },

  // ── Update confirmation ─────────────────────────────────────────────────────
  updateTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: '#fbbf24',
    marginBottom: 8,
  },
  fieldRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    fontSize: 12,
    marginBottom: 4,
  },
  fieldKey: { color: '#64748b', minWidth: 70 },
  oldVal: {
    color: '#f87171',
    textDecoration: 'line-through',
    fontFamily: 'monospace',
  },
  arrow: { color: '#475569', fontSize: 14 },
  newVal: {
    color: '#4ade80',
    fontWeight: 600,
    fontFamily: 'monospace',
  },
  buttonRow: {
    display: 'flex',
    gap: 8,
    marginTop: 10,
    justifyContent: 'flex-end',
  },
  cancelBtn: {
    padding: '5px 14px',
    border: '1px solid #334155',
    borderRadius: 6,
    background: 'transparent',
    color: '#94a3b8',
    fontSize: 12,
    cursor: 'pointer',
  },
  confirmBtn: {
    padding: '5px 16px',
    border: 'none',
    borderRadius: 6,
    background: '#1d4ed8',
    color: '#fff',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },

  // ── Update result ────────────────────────────────────────────────────────────
  resultMsg: (success) => ({
    fontSize: 13,
    fontWeight: 600,
    color: success ? '#4ade80' : '#f87171',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  }),
};

// ─── Sub-renderers ─────────────────────────────────────────────────────────────

function QueryResult({ queryResult }) {
  const { title, queryType, data } = queryResult;

  const renderData = () => {
    if (queryType === 'customer_info' && !Array.isArray(data)) {
      return Object.entries(data).map(([k, v]) => (
        <div key={k} style={s.kvRow}>
          <span style={s.kvKey}>{k.replace(/_/g, ' ')}</span>
          <span style={s.kvVal}>{v ?? '—'}</span>
        </div>
      ));
    }

    if (queryType === 'transactions') {
      return (data || []).map((t) => (
        <div key={t.id} style={s.row}>
          <span>{t.created_at?.slice(0, 10)} — {t.description || t.type}</span>
          <span style={{ color: t.type === 'refund' ? '#f87171' : '#4ade80' }}>
            {t.type === 'refund' ? '-' : ''}${t.amount}
          </span>
        </div>
      ));
    }

    if (queryType === 'products') {
      return (data || []).map((p) => (
        <div key={p.id} style={s.row}>
          <span>{p.product_name}</span>
          <span style={{ color: '#94a3b8' }}>{p.plan_tier} — {p.status}</span>
        </div>
      ));
    }

    if (queryType === 'interactions') {
      return (data || []).map((i) => (
        <div key={i.id} style={{ ...s.row, flexDirection: 'column', gap: 2 }}>
          <span style={{ color: '#64748b', fontSize: 11 }}>{i.started_at?.slice(0, 10)}</span>
          <span>{i.summary || 'No summary'}</span>
        </div>
      ));
    }

    return null;
  };

  const rows = renderData();
  return (
    <>
      <div style={s.queryTitle}>{title}</div>
      <div style={s.tableWrap}>
        {rows && rows.length > 0 ? rows : (
          <div style={{ fontSize: 12, color: '#475569' }}>No records found.</div>
        )}
      </div>
    </>
  );
}

function PendingUpdate({ pendingUpdate, onConfirm, onDismiss }) {
  const { label, currentValue, newValue, productName } = pendingUpdate;
  const title = productName ? `Update ${productName} — ${label}` : `Update ${label}`;

  return (
    <>
      <div style={s.updateTitle}>Proposed Update</div>
      <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>{title}</div>
      <div style={s.fieldRow}>
        <span style={s.fieldKey}>Current</span>
        <span style={s.oldVal}>{currentValue ?? '—'}</span>
      </div>
      <div style={s.fieldRow}>
        <span style={s.fieldKey}>New</span>
        <span style={s.newVal}>{newValue}</span>
      </div>
      <div style={s.buttonRow}>
        <button style={s.cancelBtn} onClick={onDismiss}>Dismiss</button>
        <button style={s.confirmBtn} onClick={() => onConfirm(pendingUpdate)}>
          Confirm Change
        </button>
      </div>
    </>
  );
}

function UpdateResult({ updateResult, onDismiss }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={s.resultMsg(updateResult.success)}>
        <span>{updateResult.success ? '✓' : '✕'}</span>
        <span>{updateResult.message}</span>
      </div>
      <button style={s.dismissBtn} onClick={onDismiss}>×</button>
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function ActionPanel({ queryResult, pendingUpdate, updateResult, onConfirmUpdate, onDismiss }) {
  if (!queryResult && !pendingUpdate && !updateResult) return null;

  const headerLabel = queryResult ? 'Detected Query'
    : pendingUpdate ? 'Detected Update'
    : updateResult ? 'Update Result'
    : '';

  return (
    <div style={s.panel}>
      {/* Only show header with dismiss on query and pending update */}
      {(queryResult || pendingUpdate) && (
        <div style={s.header}>
          <span style={s.label}>{headerLabel}</span>
          <button style={s.dismissBtn} onClick={onDismiss} title="Dismiss">×</button>
        </div>
      )}

      {queryResult && <QueryResult queryResult={queryResult} />}

      {pendingUpdate && (
        <PendingUpdate
          pendingUpdate={pendingUpdate}
          onConfirm={onConfirmUpdate}
          onDismiss={onDismiss}
        />
      )}

      {updateResult && (
        <UpdateResult updateResult={updateResult} onDismiss={onDismiss} />
      )}
    </div>
  );
}
