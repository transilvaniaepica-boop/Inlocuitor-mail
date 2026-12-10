import React, { useState, useEffect, useRef } from 'react';
import { X, Send, Paperclip, FileText, CheckCircle2, AlertCircle, Link2, Trash2, User, Users } from 'lucide-react';

export default function ComposeModal({ isOpen, onClose, onEmailSent, flatHierarchy = [], initialData = null, currentUser = null }) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [selectedHierarchyId, setSelectedHierarchyId] = useState('');
  const [uploadedDocs, setUploadedDocs] = useState([]);
  const [draftId, setDraftId] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  // Autocomplete Contacte
  const [contacts, setContacts] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [activeSuggestionField, setActiveSuggestionField] = useState(null); // 'to' | 'cc'
  const toInputRef = useRef(null);

  // Semnaturi per nivel ierarhic + fallback global
  const [sigConfig, setSigConfig] = useState({ defaultSignature: '', hierarchySignatures: {} });
  const [activeSignatureLabel, setActiveSignatureLabel] = useState('');
  const lastAppliedSigBlockRef = useRef('');

  useEffect(() => {
    if (isOpen) {
      loadContacts();
      loadSignatureAndSetup();
    }
  }, [isOpen, initialData]);

  const loadContacts = async () => {
    try {
      const res = await fetch('/api/contacts', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setContacts(data.contacts || []);
      }
    } catch (err) {
      console.error('Eroare incarcare contacte:', err);
    }
  };

  const resolveSignatureForHierarchy = (targetHId, configObj) => {
    const defaultSig = configObj.defaultSignature || '';
    const hSigs = configObj.hierarchySignatures || {};

    let currentId = targetHId ? String(targetHId) : '';
    const visited = new Set();
    let template = '';
    let sourceLabel = '';

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const node = flatHierarchy.find(n => String(n.id) === currentId);
      const nodeSig = hSigs[currentId];
      if (nodeSig && nodeSig.trim() !== '') {
        template = nodeSig;
        sourceLabel = node ? `${node.name} (Nv.${node.level_depth})` : `Nivel #${currentId}`;
        break;
      }
      currentId = (node && node.parent_id) ? String(node.parent_id) : '';
    }

    if (!template && defaultSig && defaultSig.trim() !== '') {
      template = defaultSig;
      sourceLabel = 'Globală implicită';
    }

    if (!template) {
      return { formatted: '', block: '', sourceLabel: '' };
    }

    const activeNode = flatHierarchy.find(n => String(n.id) === String(targetHId));
    const userLastName = (currentUser && (currentUser.lastName || currentUser.last_name)) || '';
    const userFirstName = (currentUser && (currentUser.firstName || currentUser.first_name)) || '';
    const fullName = [userLastName, userFirstName].filter(Boolean).join(' ').trim()
      || (currentUser && (currentUser.displayName || currentUser.display_name))
      || '';
    const userMail = (currentUser && (currentUser.signatureEmail || currentUser.signature_email || currentUser.email)) || '';
    const userPhone = (currentUser && currentUser.phone) || '';

    const formatted = template
      .replace(/{nume}/g, userLastName)
      .replace(/{last_name}/g, userLastName)
      .replace(/{prenume}/g, userFirstName)
      .replace(/{first_name}/g, userFirstName)
      .replace(/{telefon}/g, userPhone)
      .replace(/{phone}/g, userPhone)
      .replace(/{mail}/g, userMail)
      .replace(/{email}/g, (currentUser && currentUser.email) || userMail)
      .replace(/{name}/g, fullName)
      .replace(/{job_title}/g, (currentUser && (currentUser.jobTitle || currentUser.job_title)) || '')
      .replace(/{hierarchy}/g, (activeNode && activeNode.name) || (currentUser && currentUser.hierarchyName) || '');

    return {
      formatted,
      block: `\n\n--\n${formatted}`,
      sourceLabel
    };
  };

  const loadSignatureAndSetup = async () => {
    let loadedConfig = { defaultSignature: '', hierarchySignatures: {} };
    try {
      const res = await fetch('/api/admin/signature', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        loadedConfig = {
          defaultSignature: data.signature || '',
          hierarchySignatures: data.hierarchySignatures || {}
        };
      }
    } catch (e) {
      console.error(e);
    }
    setSigConfig(loadedConfig);

    const initialHId = (initialData && initialData.hierarchyId)
      ? String(initialData.hierarchyId)
      : (currentUser && currentUser.hierarchyId ? String(currentUser.hierarchyId) : '');

    const resolved = resolveSignatureForHierarchy(initialHId, loadedConfig);
    setActiveSignatureLabel(resolved.sourceLabel);
    lastAppliedSigBlockRef.current = resolved.block;

    if (initialData) {
      setTo(initialData.to || "");
      setCc(initialData.cc || "");
      setShowCc(Boolean(initialData.cc));
      setSubject(initialData.subject || "");
      setSelectedHierarchyId(initialHId);
      setDraftId(initialData.draftId || null);
      setUploadedDocs(Array.isArray(initialData.uploadedDocs) ? initialData.uploadedDocs : []);
      if (initialData.skipSignatureAutoInsert) {
        setBodyText(initialData.bodyText || "");
      } else if (initialData.bodyText) {
        setBodyText(resolved.block ? `${resolved.block}${initialData.bodyText}` : initialData.bodyText);
      } else {
        setBodyText(resolved.block || "");
      }
    } else {
      setTo("");
      setCc("");
      setShowCc(false);
      setSubject("");
      setSelectedHierarchyId(initialHId);
      setDraftId(null);
      setUploadedDocs([]);
      setBodyText(resolved.block || "");
    }
    setIsDraggingFile(false);
    setStatusMsg(null);
    setSuggestions([]);
  };

  const handleHierarchyChange = (newHId) => {
    setSelectedHierarchyId(newHId);
    const effectiveHId = newHId || (currentUser && currentUser.hierarchyId ? String(currentUser.hierarchyId) : '');
    const resolved = resolveSignatureForHierarchy(effectiveHId, sigConfig);
    setActiveSignatureLabel(resolved.sourceLabel);

    const prevBlock = lastAppliedSigBlockRef.current;
    const nextBlock = resolved.block;

    if (prevBlock !== nextBlock) {
      setBodyText(prevBody => {
        if (prevBlock && prevBody.includes(prevBlock)) {
          return prevBody.replace(prevBlock, nextBlock);
        }
        if (nextBlock) {
          return prevBody ? `${prevBody}${nextBlock}` : nextBlock;
        }
        return prevBody;
      });
      lastAppliedSigBlockRef.current = nextBlock;
    }
  };

  if (!isOpen) return null;

  const handleToChange = (val, field = 'to') => {
    if (field === 'to') setTo(val);
    else setCc(val);

    // Cautam ultimul email tastat (dupa virgula)
    const parts = val.split(',');
    const currentQuery = parts[parts.length - 1].trim().toLowerCase();

    if (currentQuery.length >= 1) {
      const matches = contacts.filter(c =>
        (c.name && c.name.toLowerCase().includes(currentQuery)) ||
        (c.email && c.email.toLowerCase().includes(currentQuery))
      );
      setSuggestions(matches.slice(0, 6));
      setActiveSuggestionField(field);
    } else {
      setSuggestions([]);
      setActiveSuggestionField(null);
    }
  };

  const handleSelectSuggestion = (contact) => {
    const field = activeSuggestionField || 'to';
    const currentVal = field === 'to' ? to : cc;
    const parts = currentVal.split(',');
    parts.pop(); // eliminam query-ul partial
    const prefix = parts.length > 0 ? parts.join(', ') + ', ' : '';
    const completed = `${prefix}${contact.name} <${contact.email}>, `;

    if (field === 'to') setTo(completed);
    else setCc(completed);

    setSuggestions([]);
    setActiveSuggestionField(null);
  };

  const uploadFiles = async (fileList) => {
    const selected = Array.from(fileList || []);
    if (selected.length === 0) return;

    setIsUploading(true);
    setStatusMsg({ type: 'info', text: 'Se încarcă documentele pe server și se generează link-urile securizate...' });

    const formData = new FormData();
    selected.forEach(file => {
      formData.append('documents', file);
    });

    try {
      const res = await fetch('/api/documents/upload', {
        credentials: 'include',
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Eroare la încărcarea fișierelor');
      }

      setUploadedDocs(prev => [...prev, ...data.documents]);
      setStatusMsg({
        type: 'success',
        text: `✓ ${data.documents.length} fișier(e) încărcat(e) cu succes! Vor fi transformate automat în link-uri securizate de descărcare.`
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = async (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    await uploadFiles(selected);
  };

  const handleFileDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleFileDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
  };

  const handleFileDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (isUploading) return;

    const droppedFiles = e.dataTransfer ? e.dataTransfer.files : null;
    if (droppedFiles && droppedFiles.length > 0) {
      await uploadFiles(droppedFiles);
    }
  };

  const handleRemoveDoc = (index) => {
    setUploadedDocs(prev => prev.filter((_, i) => i !== index));
  };

  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    setStatusMsg({ type: 'info', text: 'Se salvează mesajul în Ciorne...' });
    try {
      const res = await fetch('/api/drafts', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId,
          to: to.trim(),
          cc: cc.trim(),
          subject: subject.trim(),
          bodyText: bodyText,
          hierarchyId: selectedHierarchyId || null,
          documentIds: uploadedDocs.map(d => d.id).filter(Boolean)
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvarea ciornei');
      setDraftId(data.draftId);
      setStatusMsg({ type: 'success', text: '✓ Mesajul a fost salvat în folderul Ciorne.' });
      if (onEmailSent) {
        onEmailSent('Mesajul a fost salvat în Ciorne.', true);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!to.trim()) {
      setStatusMsg({ type: 'error', text: 'Introduceți adresa de e-mail a destinatarului.' });
      return;
    }

    setIsSending(true);
    setStatusMsg({ type: 'info', text: 'Se trimite e-mailul...' });

    try {
      const res = await fetch('/api/mail/send', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: to.trim(),
          cc: cc.trim(),
          subject: subject.trim(),
          bodyText: bodyText,
          hierarchyId: selectedHierarchyId || null,
          documentIds: uploadedDocs.map(d => d.id).filter(Boolean),
          draftId: draftId
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Eroare la trimiterea e-mailului');
      }

      if (onEmailSent) {
        onEmailSent(`E-mailul a fost trimis cu succes către ${to.trim()}! Documente transformate în link: ${uploadedDocs.length}`);
      }
      onClose();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onDragOver={(e) => { e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); }}
    >
      <div
        className="modal-content"
        style={{ maxWidth: '680px', width: '92%', maxHeight: '92vh', overflowY: 'auto' }}
        onDragOver={handleFileDragOver}
        onDrop={handleFileDrop}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: '#2563eb', padding: '6px', borderRadius: '8px', color: '#fff', display: 'flex' }}>
              <Send size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>Mesaj Nou (Outgoing Email)</h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Trimite e-mail securizat cu transformare automată a fișierelor în link-uri de descărcare
              </span>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose} disabled={isSending}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px' }}>
          {statusMsg && (
            <div style={{
              padding: '10px 14px',
              borderRadius: '6px',
              marginBottom: '16px',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: statusMsg.type === 'error' ? 'rgba(239, 68, 68, 0.15)' : (statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)'),
              color: statusMsg.type === 'error' ? '#fca5a5' : (statusMsg.type === 'success' ? '#86efac' : '#93c5fd'),
              border: `1px solid ${statusMsg.type === 'error' ? '#ef4444' : (statusMsg.type === 'success' ? '#10b981' : '#3b82f6')}`
            }}>
              {statusMsg.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="form-group" style={{ marginBottom: '12px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Către (Destinatar):</label>
              {!showCc && (
                <button
                  type="button"
                  onClick={() => setShowCc(true)}
                  style={{ background: 'none', border: 'none', color: '#60a5fa', fontSize: '0.75rem', cursor: 'pointer', padding: 0 }}
                >
                  + Adaugă Cc (Copie)
                </button>
              )}
            </div>
            <input
              type="text"
              required
              value={to}
              onChange={(e) => handleToChange(e.target.value, 'to')}
              placeholder="Nume sau email (ex: client@exemplu.ro, coleg@pbasig.ro)..."
              style={{ width: '100%', padding: '8px 12px' }}
              autoComplete="off"
            />

            {/* Meniu sugestii autocomplete contacte */}
            {activeSuggestionField === 'to' && suggestions.length > 0 && (
              <div style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 100,
                background: 'var(--bg-secondary, #1e293b)',
                border: '1px solid var(--border-color, #334155)',
                borderRadius: '6px',
                boxShadow: '0 8px 16px rgba(0,0,0,0.4)',
                maxHeight: '180px',
                overflowY: 'auto'
              }}>
                {suggestions.map(c => (
                  <div
                    key={c.id}
                    onClick={() => handleSelectSuggestion(c)}
                    style={{
                      padding: '8px 12px',
                      cursor: 'pointer',
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.82rem'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.15)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{c.name} {c.is_global ? <span style={{ fontSize: '0.68rem', color: '#60a5fa', border: '1px solid #3b82f6', borderRadius: '4px', padding: '1px 4px' }}>Global</span> : ''}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.email} {c.company ? `• ${c.company}` : ''}</div>
                    </div>
                    <span style={{ fontSize: '0.7rem', color: '#93c5fd' }}>Selectează</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {showCc && (
            <div className="form-group" style={{ marginBottom: '12px', position: 'relative' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Cc (Copie):</label>
              <input
                type="text"
                value={cc}
                onChange={(e) => handleToChange(e.target.value, 'cc')}
                placeholder="colegi@pbasig.ro, director@pbasig.ro"
                style={{ width: '100%', padding: '8px 12px' }}
                autoComplete="off"
              />

              {activeSuggestionField === 'cc' && suggestions.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 100,
                  background: 'var(--bg-secondary, #1e293b)',
                  border: '1px solid var(--border-color, #334155)',
                  borderRadius: '6px',
                  boxShadow: '0 8px 16px rgba(0,0,0,0.4)',
                  maxHeight: '180px',
                  overflowY: 'auto'
                }}>
                  {suggestions.map(c => (
                    <div
                      key={c.id}
                      onClick={() => handleSelectSuggestion(c)}
                      style={{
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.82rem'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.15)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{c.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.email}</div>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: '#93c5fd' }}>Selectează</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '12px', marginBottom: '12px' }}>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Subiect:</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex: Documente contractuale / Oferta"
                style={{ width: '100%', padding: '8px 12px' }}
              />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Nivel Ierarhic Asociat:</label>
              <select
                value={selectedHierarchyId}
                onChange={(e) => handleHierarchyChange(e.target.value)}
                style={{ width: '100%', padding: '8px 12px' }}
              >
                <option value="">-- Fără asignare --</option>
                {flatHierarchy.map(node => (
                  <option key={node.id} value={node.id}>
                    {'\u00a0'.repeat((node.level_depth - 1) * 2)}[Niv. {node.level_depth}] {node.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" style={{ fontSize: '0.8rem' }}>Mesaj Text:</label>
              {activeSignatureLabel && (
                <span style={{ fontSize: '0.72rem', color: '#86efac' }}>
                  Semnătură aplicată: <strong>{activeSignatureLabel}</strong>
                </span>
              )}
            </div>
            <textarea
              rows={7}
              spellCheck="true"
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Scrieți conținutul mesajului aici..."
              style={{ width: '100%', padding: '10px 12px', resize: 'vertical' }}
            />
          </div>

          {/* ZONA DOCUMENTELOR TRANSFORMATE IN LINK (CU DRAG & DROP) */}
          <div
            onDragEnter={handleFileDragOver}
            onDragOver={handleFileDragOver}
            onDragLeave={handleFileDragLeave}
            onDrop={handleFileDrop}
            style={{
              background: isDraggingFile ? 'rgba(59, 130, 246, 0.16)' : 'var(--bg-secondary, rgba(255,255,255,0.03))',
              border: isDraggingFile ? '2px dashed #60a5fa' : '1px dashed rgba(255, 255, 255, 0.25)',
              borderRadius: '8px',
              padding: '14px',
              marginBottom: '16px',
              transition: 'all 0.15s ease'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600 }}>
                <Link2 size={16} color="#38bdf8" />
                <span>
                  {isDraggingFile
                    ? 'Eliberați fișierele aici pentru încărcare!'
                    : 'Documente Atașate (Drag & Drop) → Transformare Automată în Link'}
                </span>
              </div>

              <label className="btn btn-secondary" style={{ cursor: isUploading ? 'not-allowed' : 'pointer', fontSize: '0.785rem', padding: '5px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Paperclip size={14} />
                <span>{isUploading ? 'Se încarcă...' : 'Atașează Documente'}</span>
                <input
                  type="file"
                  multiple
                  onChange={handleFileSelect}
                  disabled={isUploading}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <p style={{ margin: '0 0 10px 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Trageți și plasați fișierele direct în această casetă (sau în fereastră) ori apăsați „Atașează Documente”. Fișierele primesc automat link securizat de descărcare.
            </p>

            {uploadedDocs.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {uploadedDocs.map((doc, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    background: 'rgba(59, 130, 246, 0.1)',
                    border: '1px solid rgba(59, 130, 246, 0.25)',
                    fontSize: '0.8rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FileText size={16} color="#60a5fa" />
                      <span style={{ fontWeight: 600 }}>{doc.original_filename || doc.filename}</span>
                      {(doc.file_size || doc.size) && (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                          ({((doc.file_size || doc.size) / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        padding: '2px 8px',
                        background: '#10b981',
                        color: '#fff',
                        borderRadius: '4px',
                        fontSize: '0.7rem',
                        fontWeight: 600
                      }}>
                        Link Activ
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDoc(idx)}
                        style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer', padding: '2px' }}
                        title="Șterge documentul"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleSaveDraft}
              disabled={isSending || isUploading || isSavingDraft}
              title="Salvează mesajul curent în dosarul Ciorne"
            >
              {isSavingDraft ? 'Se salvează...' : 'Salvează ca Ciornă'}
            </button>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={isSending || isUploading}
              >
                Anulează
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSending || isUploading}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 18px' }}
              >
                <Send size={16} />
                <span>{isSending ? 'Se trimite...' : 'Trimite E-mail'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
