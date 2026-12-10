import React, { useState, useEffect } from 'react';
import { 
  Users, UserPlus, Search, Edit2, Trash2, Mail, Phone, Building, 
  Download, Upload, Star, Check, X, Tag, RefreshCw
} from 'lucide-react';

export default function ContactsModal({ isOpen, onClose, onSelectContact, onShowToast, currentUser, isAdmin }) {
  const [contacts, setContacts] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [isEditing, setIsEditing] = useState(false);
  const [editingContact, setEditingContact] = useState(null);
  const [isHarvesting, setIsHarvesting] = useState(false);

  // Campuri formular
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [groupName, setGroupName] = useState('');
  const [notes, setNotes] = useState('');
  const [isGlobal, setIsGlobal] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadAndHarvest();
    }
  }, [isOpen]);

  const loadAndHarvest = async () => {
    await loadContacts();
    if (currentUser) {
      try {
        const res = await fetch('/api/contacts/harvest', { method: 'POST', credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          if (data.addedCount > 0) {
            await loadContacts();
          }
        }
      } catch (_) {}
    }
  };

  const handleManualHarvest = async () => {
    setIsHarvesting(true);
    try {
      const res = await fetch('/api/contacts/harvest', { method: 'POST', credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la scanare');
      await loadContacts();
      onShowToast(
        data.addedCount > 0
          ? `Au fost extrase și adăugate ${data.addedCount} adrese noi din e-mailuri!`
          : 'Toate adresele din e-mailuri sunt deja în Address Book.',
        'success'
      );
    } catch (err) {
      onShowToast(err.message, 'error');
    } finally {
      setIsHarvesting(false);
    }
  };

  const loadContacts = async () => {
    try {
      const res = await fetch('/api/contacts', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setContacts(data.contacts || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!isOpen) return null;

  const handleOpenNew = () => {
    setEditingContact(null);
    setName('');
    setEmail('');
    setPhone('');
    setCompany('');
    setGroupName('');
    setNotes('');
    setIsGlobal(false);
    setIsEditing(true);
  };

  const handleOpenEdit = (c) => {
    setEditingContact(c);
    setName(c.name || '');
    setEmail(c.email || '');
    setPhone(c.phone || '');
    setCompany(c.company || '');
    setGroupName(c.group_name || '');
    setNotes(c.notes || '');
    setIsGlobal(Boolean(c.is_global));
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      onShowToast('Numele și adresa de email sunt obligatorii.', 'error');
      return;
    }

    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        company: company.trim(),
        group_name: groupName.trim(),
        notes: notes.trim(),
        is_global: isGlobal
      };

      const url = editingContact ? `/api/contacts/${editingContact.id}` : '/api/contacts';
      const method = editingContact ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Eroare la salvare contact');

      onShowToast(editingContact ? 'Contactul a fost actualizat!' : 'Contactul a fost adăugat!', 'success');
      setIsEditing(false);
      loadContacts();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleDelete = async (contact) => {
    if (!window.confirm(`Sigur doriți să ștergeți contactul "${contact.name}"?`)) return;
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Eroare la ștergere');
      onShowToast('Contactul a fost șters.', 'info');
      loadContacts();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  // Colectare grupuri unice
  const uniqueGroups = ['ALL', ...Array.from(new Set(contacts.map(c => c.group_name).filter(Boolean)))];

  // Filtrare contacte
  const filteredContacts = contacts.filter(c => {
    const matchesGroup = selectedGroup === 'ALL' || c.group_name === selectedGroup;
    const matchesSearch = !searchTerm || 
      (c.name && c.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.email && c.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.company && c.company.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesGroup && matchesSearch;
  });

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '850px', width: '95%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        {/* Antet Modal */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: '#2563eb', padding: '6px', borderRadius: '8px', color: '#fff', display: 'flex' }}>
              <Users size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>Address Book (Agendă Adrese E-mail)</h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Toate adresele dvs. de e-mail ({contacts.length}) &mdash; colectate automat din mesaje primite/CC, personale și globale
              </span>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Corp Modal */}
        <div style={{ padding: '16px 20px', flex: 1, overflowY: 'auto' }}>
          {isEditing ? (
            <form onSubmit={handleSave} style={{ background: 'var(--bg-secondary)', padding: '20px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ margin: '0 0 16px 0', fontSize: '1rem', fontWeight: 600 }}>
                {editingContact ? 'Editează Contact' : 'Adaugă Contact Nou'}
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Nume Complet *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ion Popescu"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Adresă E-mail *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ion.popescu@client.ro"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Telefon</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="07xxxxxxxx"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Companie / Organizație</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Ex: Omniasig, Allianz..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Grup / Categorie</label>
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Ex: Brokeri, Flote, Conducere"
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label" style={{ fontSize: '0.8rem' }}>Observații / Note</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Informații suplimentare despre acest contact..."
                />
              </div>

              {isAdmin && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <input
                    type="checkbox"
                    id="isGlobalContact"
                    checked={isGlobal}
                    onChange={(e) => setIsGlobal(e.target.checked)}
                  />
                  <label htmlFor="isGlobalContact" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>
                    <strong>Agendă Globală:</strong> vizibil pentru toți utilizatorii din companie
                  </label>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>
                  Anulează
                </button>
                <button type="submit" className="btn btn-primary">
                  Salvează Contact
                </button>
              </div>
            </form>
          ) : (
            <div>
              {/* Bara de unelte si actiuni */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
                  <div className="search-box" style={{ flex: 1, margin: 0 }}>
                    <Search size={15} className="search-icon" />
                    <input
                      type="text"
                      placeholder="Caută în contacte (nume, email, firmă)..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      style={{ fontSize: '0.85rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {currentUser && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleManualHarvest}
                      disabled={isHarvesting}
                      title="Extrage în Address Book toate adresele (From, To, CC) din mesajele existente"
                      style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
                    >
                      <RefreshCw size={14} className={isHarvesting ? 'animate-spin' : ''} />
                      <span>{isHarvesting ? 'Se scanează...' : 'Preia din Mailuri'}</span>
                    </button>
                  )}

                  <a
                    href="/api/contacts/export/csv"
                    className="btn btn-secondary btn-sm"
                    download
                    title="Exportă Address Book ca fișier CSV"
                    style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Download size={14} />
                    <span>Export CSV</span>
                  </a>

                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleOpenNew}
                    style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <UserPlus size={14} />
                    <span>Adaugă Contact</span>
                  </button>
                </div>
              </div>

              {/* Filtrare pe grupuri */}
              {uniqueGroups.length > 1 && (
                <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  {uniqueGroups.map(grp => (
                    <button
                      key={grp}
                      onClick={() => setSelectedGroup(grp)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        background: selectedGroup === grp ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255,255,255,0.03)',
                        border: `1px solid ${selectedGroup === grp ? '#3b82f6' : 'var(--border-color)'}`,
                        color: selectedGroup === grp ? '#93c5fd' : 'var(--text-muted)'
                      }}
                    >
                      {grp === 'ALL' ? 'Toate' : grp}
                    </button>
                  ))}
                </div>
              )}

              {/* Tabelul de contacte */}
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.785rem' }}>
                      <th style={{ padding: '10px 14px' }}>Nume & Email</th>
                      <th style={{ padding: '10px 14px' }}>Companie / Telefon</th>
                      <th style={{ padding: '10px 14px' }}>Grup & Tip</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Acțiuni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredContacts.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          Niciun contact găsit în agendă.
                        </td>
                      </tr>
                    ) : (
                      filteredContacts.map(c => (
                        <tr key={c.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ fontWeight: 600 }}>{c.name}</div>
                            <div style={{ fontSize: '0.785rem', color: '#60a5fa' }}>{c.email}</div>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <div>{c.company || '—'}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.phone || ''}</div>
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                              {c.group_name && (
                                <span style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#93c5fd', padding: '2px 6px', borderRadius: '4px', fontSize: '0.72rem' }}>
                                  {c.group_name}
                                </span>
                              )}
                              {c.is_global ? (
                                <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#86efac', border: '1px solid #10b981', padding: '2px 6px', borderRadius: '4px', fontSize: '0.72rem' }}>
                                  Global
                                </span>
                              ) : c.source === 'auto' ? (
                                <span style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#d8b4fe', border: '1px solid rgba(168, 85, 247, 0.4)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.72rem' }}>
                                  Auto din mail
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>Personal</span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              {onSelectContact && (
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => onSelectContact(c)}
                                  title="Trimite e-mail acestui contact"
                                >
                                  <Mail size={13} />
                                </button>
                              )}
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleOpenEdit(c)}
                                title="Editează contactul"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDelete(c)}
                                title="Șterge contactul"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}