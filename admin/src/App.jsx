import React, { useState } from 'react';
import DocumentUpload from './components/DocumentUpload/DocumentUpload.jsx';
import KnowledgeBaseList from './components/KnowledgeBaseList/KnowledgeBaseList.jsx';

const s = {
  app: { minHeight: '100vh', padding: 24, maxWidth: 860, margin: '0 auto' },
  header: { fontSize: 20, fontWeight: 700, color: '#f1f5f9', marginBottom: 4 },
  sub: { fontSize: 13, color: '#64748b', marginBottom: 28 },
};

export default function App() {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div style={s.app}>
      <div style={s.header}>Knowledge Base Admin</div>
      <div style={s.sub}>Upload product, policy, and service documents to be used by the AI assistant.</div>
      <DocumentUpload onUploaded={() => setRefreshKey((k) => k + 1)} />
      <KnowledgeBaseList refreshKey={refreshKey} />
    </div>
  );
}
