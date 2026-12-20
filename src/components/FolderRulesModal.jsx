import React, { useState, useEffect } from 'react';
import { Filter, Plus, Trash2, X, Play, Folder } from 'lucide-react';

export default function FolderRulesModal({
  isOpen,
  onClose,
  userFolders = [],
  rules = [],
  initialFolderName = '',
  onReloadFolders,
  onReloadEmails,
  onShowToast
}) {
  const [selectedFolderName, setSelectedFolderName] = useState('');
  const [matchPattern, setMatchPattern] = useState('');
  const [matchField, setMatchField] = useState('any');
  const [applyExisting, setApplyExisting] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (initialFolderName) {
        setSelectedFolderName(initialFolderName);
      } else if (!selectedFolderName) {
        setSelectedFolderName(userFolders.length > 0 ? userFolders[0].name : 'SPAM');
      }
    }
  }, [isOpen, initialFolderName, userFolders]);

  if (!isOpen) return null;

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!selectedFolderName || !matchPattern.trim()) {
      onShowToast('Selectați dosarul și introduceți adresa de email sau domeniul.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const folderObj = userFolders.find(f => f.name === selectedFolderName);
      const res = await fetch('/api/user/folder-rules', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder_id: folderObj ? folderObj.id : null,
          folder_name: selectedFolderName,
          match_pattern: matchPattern.trim(),
          match_field: matchField,
          apply_existing: applyExisting
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la adăugarea regulii');

      onShowToast(
        applyExisting && data.movedCount > 0
          ? `Regulă salvată! ${data.movedCount} e-mailuri existente au fost mutate automat în "${selectedFolderName}".`
          : `Regulă salvată pentru dosarul "${selectedFolderName}"!`,
        'success'
      );
      setMatchPattern('');
      if (onReloadFolders) onReloadFolders();
      if (onReloadEmails) onReloadEmails();
    } catch (err) {
      onShowToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRule = async (ruleId) => {
    try {
      const res = await fetch(`/api/user/folder-rules/${ruleId}`, {
        credentials: 'include',
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Eroare la ștergerea regulii');
      onShowToast('Regula a fost ștearsă.', 'info');
      if (onReloadFolders) onReloadFolders();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleApplyAllNow = async () => {
    try {
      const res = await fetch('/api/user/folder-rules/apply', {
        credentials: 'include',
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la aplicarea regulilor');
      onShowToast(`Regulile au fost aplicate: ${data.movedCount} e-mailuri mutate.`, 'success');
      if (onReloadFolders) onReloadFolders();
      if (onReloadEmails) onReloadEmails();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '720px', width: '94%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: '#2563eb', padding: '6px', borderRadius: '8px', color: '#fff', display: 'flex' }}>
              <Filter size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>Reguli Automate pentru Dosare</h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Direcționează automat e-mailurile de la anumite adrese sau domenii direct în dosarele dorite
              </span>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
          <form onSubmit={handleAddRule} style={{ background: 'var(--bg-secondary)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Adresă, Domeniu sau Text Subiect *</label>
                <input
                  type="text"
                  required
                  value={matchPattern}
                  onChange={(e) => setMatchPattern(e.target.value)}
                  placeholder="ex: promo@site.ro, @domeniu.ro, factură"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Unde se caută</label>
                <select value={matchField} onChange={(e) => setMatchField(e.target.value)}>
                  <option value="any">Oriunde (Expeditor, Destinatar, CC, Subiect)</option>
                  <option value="sender">Doar Expeditor (From)</option>
                  <option value="recipient">Doar Destinatar / CC</option>
                  <option value="subject">Doar Subiect</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Mută automat în Dosarul *</label>
                <select value={selectedFolderName} onChange={(e) => setSelectedFolderName(e.target.value)}>
                  <option value="SPAM">Spam</option>
                  <option value="TRASH">Coș de gunoi (Mesaje Șterse)</option>
                  <option value="INBOX">Primite (Inbox)</option>
                  {userFolders.map(f => (
                    <option key={f.id} value={f.name}>{f.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={applyExisting}
                  onChange={(e) => setApplyExisting(e.target.checked)}
                />
                <span>Mută imediat și mesajele deja primite care corespund</span>
              </label>

              <button type="submit" className="btn btn-primary btn-sm" disabled={isSubmitting}>
                <Plus size={14} />
                <span>{isSubmitting ? 'Se salvează...' : 'Adaugă Regulă'}</span>
              </button>
            </div>
          </form>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 600 }}>Reguli Active ({rules.length})</h4>
            {rules.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleApplyAllNow}>
                <Play size={13} />
                <span>Aplică regulile pe mesajele existente</span>
              </button>
            )}
          </div>

          <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 14px' }}>Adresă / Domeniu</th>
                  <th style={{ padding: '10px 14px' }}>Condiție</th>
                  <th style={{ padding: '10px 14px' }}>Dosar Destinație</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Șterge</th>
                </tr>
              </thead>
              <tbody>
                {rules.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Nu există reguli configurate încă.
                    </td>
                  </tr>
                ) : (
                  rules.map(r => (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600, color: '#93c5fd' }}>{r.match_pattern}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>
                        {r.match_field === 'sender'
                          ? 'Expeditor (From)'
                          : (r.match_field === 'recipient'
                            ? 'Destinatar / CC'
                            : (r.match_field === 'subject' ? 'Subiect' : 'Oriunde (Exp./Dest./CC/Subiect)'))}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: r.folder_name === 'SPAM' ? 'rgba(245, 158, 11, 0.15)' : (r.folder_name === 'TRASH' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(59, 130, 246, 0.15)'), color: r.folder_name === 'SPAM' ? '#fcd34d' : (r.folder_name === 'TRASH' ? '#fca5a5' : '#93c5fd'), padding: '2px 8px', borderRadius: '4px', fontSize: '0.78rem' }}>
                          <Folder size={12} />
                          {r.folder_name === 'SPAM' ? 'Spam' : (r.folder_name === 'TRASH' ? 'Coș de gunoi' : (r.folder_name === 'INBOX' ? 'Primite' : r.folder_name))}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteRule(r.id)}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
