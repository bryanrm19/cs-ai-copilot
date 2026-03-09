import React, { useRef, useState } from 'react';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

const s = {
  box: { background: '#1e293b', borderRadius: 10, padding: 24, marginBottom: 20 },
  title: { fontSize: 15, fontWeight: 700, color: '#f1f5f9', marginBottom: 12 },
  dropzone: (dragging) => ({
    border: `2px dashed ${dragging ? '#3b82f6' : '#334155'}`,
    borderRadius: 8, padding: '32px 20px', textAlign: 'center',
    cursor: 'pointer', transition: 'border-color 0.2s',
    background: dragging ? '#0f2040' : 'transparent',
  }),
  hint: { color: '#64748b', fontSize: 13, marginTop: 6 },
  nameInput: { width: '100%', background: '#0f172a', border: '1px solid #334155', borderRadius: 6, padding: '7px 10px', color: '#f1f5f9', fontSize: 13, marginTop: 12, outline: 'none' },
  uploadBtn: (uploading) => ({
    marginTop: 12, padding: '8px 18px', background: uploading ? '#1e3a5f' : '#1d4ed8',
    color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600,
    cursor: uploading ? 'not-allowed' : 'pointer',
  }),
  status: (ok) => ({ marginTop: 10, fontSize: 13, color: ok ? '#4ade80' : '#f87171' }),
};

export default function DocumentUpload({ onUploaded }) {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [name, setName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState(null);
  const inputRef = useRef();

  function handleFile(f) {
    setFile(f);
    setName(f.name.replace(/\.[^.]+$/, ''));
    setStatus(null);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }

  async function upload() {
    if (!file) return;
    setUploading(true);
    setStatus(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', name || file.name);
      const res = await fetch(`${BACKEND_URL}/api/knowledge/upload`, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setStatus({ ok: true, message: `Indexed ${data.chunkCount} chunks from "${data.name}"` });
      setFile(null);
      setName('');
      onUploaded?.();
    } catch (err) {
      setStatus({ ok: false, message: err.message });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div style={s.box}>
      <div style={s.title}>Upload Document</div>
      <div
        style={s.dropzone(dragging)}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current.click()}
      >
        <input ref={inputRef} type="file" hidden accept=".pdf,.docx,.doc,.txt,.md" onChange={(e) => e.target.files[0] && handleFile(e.target.files[0])} />
        {file
          ? <span style={{ color: '#f1f5f9', fontSize: 13 }}>{file.name} ({(file.size / 1024).toFixed(0)} KB)</span>
          : <>
              <span style={{ color: '#94a3b8', fontSize: 13 }}>Drop a file here or click to browse</span>
              <div style={s.hint}>PDF, DOCX, TXT, MD — max 20 MB</div>
            </>}
      </div>
      {file && (
        <>
          <input
            style={s.nameInput}
            placeholder="Document display name (optional)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button style={s.uploadBtn(uploading)} onClick={upload} disabled={uploading}>
            {uploading ? 'Indexing...' : 'Upload & Index'}
          </button>
        </>
      )}
      {status && <div style={s.status(status.ok)}>{status.message}</div>}
    </div>
  );
}
