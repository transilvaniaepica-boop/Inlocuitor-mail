import React, { useState, useEffect } from 'react';
import {
  Search, Star, Tag, Paperclip, Calendar, User,
  Trash2, ChevronLeft, ChevronRight, Reply, Forward,
  Download, Mail, CheckCircle2, AlertCircle, PlusCircle, ExternalLink, Link2, Eye, EyeOff,
  UserCheck, UserX, FileDown, MessageSquare, Folder, RotateCcw, FileEdit,
  ShieldAlert, UserPlus, Copy
} from 'lucide-react';

export default function MailView({
  currentUser,
  onOpenLogin,
  emails = [],
  selectedEmail,
  onSelectEmail,
  searchTerm,
  setSearchTerm,
  flatHierarchy = [],
  userFolders = [],
  selectedFolder = '',
  onAssignHierarchy,
  onMoveEmailToFolder,
  onRestoreEmail,
  onEmptyTrash,
  onToggleStar,
  onDeleteEmail,
  onOpenCompose,
  onToggleRead,
  onToggleClaim,
  onDragStartEmail,
  onAddContactFromSender,
  isThreaded = false,
  onToggleThreaded
}) {
  const [filterType, setFilterType] = useState('all'); // 'all' | 'unread' | 'starred'
  const [senderContextMenu, setSenderContextMenu] = useState(null); // { x, y, name, email }

  useEffect(() => {
    if (!senderContextMenu) return;
    const handleClose = () => setSenderContextMenu(null);
    window.addEventListener('click', handleClose);
    return () => window.removeEventListener('click', handleClose);
  }, [senderContextMenu]);

  const handleSenderContextMenu = (e, emailObj) => {
    if (!emailObj || !emailObj.sender_email) return;
    e.preventDefault();
    e.stopPropagation();
    setSenderContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 240),
      y: Math.min(e.clientY, window.innerHeight - 150),
      name: emailObj.sender_name || emailObj.sender_email,
      email: emailObj.sender_email
    });
  };
  if (!currentUser) {
    return (
      <div className="mail-view-container" style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", width: "100%" }}>
        <div style={{
          maxWidth: "480px",
          textAlign: "center",
          padding: "36px",
          background: "rgba(15, 23, 42, 0.7)",
          border: "1px solid rgba(59, 130, 246, 0.2)",
          borderRadius: "12px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.3)"
        }}>
          <div style={{
            width: "60px",
            height: "60px",
            borderRadius: "50%",
            background: "rgba(59, 130, 246, 0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px auto",
            color: "#60a5fa"
          }}>
            <Mail size={30} />
          </div>
          <h2 style={{ margin: "0 0 10px 0", fontSize: "1.25rem", fontWeight: 700 }}>
            Confidențialitate & Protecție E-mail
          </h2>
          <p style={{ margin: "0 0 20px 0", fontSize: "0.85rem", color: "var(--text-muted)", lineHeight: "1.6" }}>
            E-mailurile fiecărui utilizator sunt <strong>complet private</strong>. Nimeni &mdash; nici chiar administratorul sistemului &mdash; nu are acces la corespondența dvs. fără credențialele dvs. personale.
          </p>
          <button
            className="btn btn-primary"
            onClick={onOpenLogin}
            style={{ padding: "9px 22px", fontSize: "0.9rem", fontWeight: 600 }}
          >
            Autentificare în Contul Dvs.
          </button>
        </div>
      </div>
    );
  }

  // Indexul emailului curent pentru navigare Urmatorul / Anteriorul
  const currentIndex = selectedEmail
    ? emails.findIndex(e => e.id === selectedEmail.id)
    : -1;

  const handleNext = () => {
    if (currentIndex >= 0 && currentIndex < emails.length - 1) {
      onSelectEmail(emails[currentIndex + 1]);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      onSelectEmail(emails[currentIndex - 1]);
    }
  };

  // Parsare atasamente / documente
  let parsedAttachments = [];
  try {
    if (selectedEmail && selectedEmail.attachments_json) {
      parsedAttachments = JSON.parse(selectedEmail.attachments_json);
    }
  } catch (e) {
    parsedAttachments = [];
  }

  // Filtrare rapida locala a listei
  const filteredEmails = emails.filter(email => {
    if (filterType === 'unread') return !email.is_read;
    if (filterType === 'starred') return email.is_flagged;
    return true;
  });

  return (
    <div className="mail-view-container">
      {/* Panou Lista Mesaje */}
      <div className="mail-list-panel">
        <div className="mail-list-toolbar" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              className="btn btn-primary"
              onClick={() => onOpenCompose && onOpenCompose()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                fontSize: '0.85rem',
                fontWeight: 600,
                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                boxShadow: '0 2px 6px rgba(37,99,235,0.3)',
                whiteSpace: 'nowrap'
              }}
              title="Compune un nou e-mail"
            >
              <PlusCircle size={15} />
              <span>Compune</span>
            </button>

            <div className="search-box" style={{ flex: 1, margin: 0 }}>
              <Search size={15} className="search-icon" />
              <input
                type="text"
                placeholder="Caută în e-mailuri..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ fontSize: '0.85rem' }}
              />
            </div>
          </div>

          {/* Filtre rapide */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '6px', fontSize: '0.75rem' }}>
              <button
                onClick={() => setFilterType('all')}
                style={{
                  background: filterType === 'all' ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                  border: `1px solid ${filterType === 'all' ? '#3b82f6' : 'rgba(255,255,255,0.1)'}`,
                  color: filterType === 'all' ? '#93c5fd' : 'var(--text-muted)',
                  borderRadius: '4px',
                  padding: '3px 8px',
                  cursor: 'pointer'
                }}
              >
                Toate ({emails.length})
              </button>
              <button
                onClick={() => setFilterType('unread')}
                style={{
                  background: filterType === 'unread' ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                  border: `1px solid ${filterType === 'unread' ? '#3b82f6' : 'rgba(255,255,255,0.1)'}`,
                  color: filterType === 'unread' ? '#93c5fd' : 'var(--text-muted)',
                  borderRadius: '4px',
                  padding: '3px 8px',
                  cursor: 'pointer'
                }}
              >
                Necitite ({emails.filter(e => !e.is_read).length})
              </button>
              <button
                onClick={() => setFilterType('starred')}
                style={{
                  background: filterType === 'starred' ? 'rgba(245, 158, 11, 0.2)' : 'transparent',
                  border: `1px solid ${filterType === 'starred' ? '#f59e0b' : 'rgba(255,255,255,0.1)'}`,
                  color: filterType === 'starred' ? '#fcd34d' : 'var(--text-muted)',
                  borderRadius: '4px',
                  padding: '3px 8px',
                  cursor: 'pointer'
                }}
              >
                Importante ({emails.filter(e => e.is_flagged).length})
              </button>
            </div>

            {onToggleThreaded && (
              <button
                onClick={onToggleThreaded}
                title={isThreaded ? "Dezactivează gruparea pe conversații" : "Grupează mesaje pe conversații (Threaded)"}
                style={{
                  background: isThreaded ? 'rgba(168, 85, 247, 0.2)' : 'transparent',
                  border: `1px solid ${isThreaded ? '#a855f7' : 'rgba(255,255,255,0.1)'}`,
                  color: isThreaded ? '#d8b4fe' : 'var(--text-muted)',
                  borderRadius: '4px',
                  padding: '3px 8px',
                  fontSize: '0.72rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <MessageSquare size={12} />
                <span>Conversații</span>
              </button>
            )}
          </div>

          {selectedFolder === 'TRASH' && emails.length > 0 && onEmptyTrash && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Sigur doriți să ștergeți definitiv toate cele ${emails.length} mesaje din Mesaje Șterse?`)) {
                  onEmptyTrash();
                }
              }}
              className="btn btn-danger btn-sm"
              style={{ width: '100%', justifyContent: 'center', fontSize: '0.76rem', padding: '5px 8px' }}
            >
              <Trash2 size={13} />
              <span>Golește Mesaje Șterse ({emails.length})</span>
            </button>
          )}
        </div>

        <div className="mail-items-container">
          {filteredEmails.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Niciun e-mail găsit în această vizualizare.
            </div>
          ) : (
            filteredEmails.map(email => (
              <div
                key={email.id}
                draggable="true"
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', email.id.toString());
                  if (onDragStartEmail) onDragStartEmail(email);
                }}
                className={`mail-card ${email.is_read ? '' : 'unread'} ${selectedEmail?.id === email.id ? 'selected' : ''}`}
                onClick={() => onSelectEmail(email)}
                style={{ cursor: 'grab' }}
              >
                <div className="mail-card-header">
                  <span
                    className="mail-sender"
                    onContextMenu={(e) => handleSenderContextMenu(e, email)}
                    title="Click dreapta pentru a adăuga expeditorul în Agendă"
                  >
                    {email.sender_name || email.sender_email}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleStar(email);
                      }}
                      style={{ cursor: 'pointer', color: email.is_flagged ? '#f59e0b' : '#64748b' }}
                      title={email.is_flagged ? 'Elimină marcaj' : 'Marchează ca important'}
                    >
                      <Star size={14} fill={email.is_flagged ? '#f59e0b' : 'none'} />
                    </span>
                    <span className="mail-date">
                      {new Date(email.date_received).toLocaleDateString('ro-RO', {
                        day: '2-digit',
                        month: 'short'
                      })}
                    </span>
                  </div>
                </div>

                <div className="mail-subject" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                    {email.subject || '(Fără subiect)'}
                  </span>
                  {email.attachments_json && email.attachments_json !== '[]' && (
                    <Paperclip size={13} style={{ color: '#38bdf8', flexShrink: 0 }} title="Conține atașamente / fișiere" />
                  )}
                </div>

                {email.body_snippet && (
                  <div style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    marginTop: '2px'
                  }}>
                    {email.body_snippet.replace(/\s+/g, ' ').trim()}
                  </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px', gap: '6px', flexWrap: 'wrap' }}>
                  {email.hierarchy_name ? (
                    <span
                      className="hierarchy-tag"
                      style={{
                        backgroundColor: `${email.hierarchy_color || '#3b82f6'}20`,
                        color: email.hierarchy_color || '#60a5fa',
                        border: `1px solid ${email.hierarchy_color || '#3b82f6'}40`,
                        margin: 0
                      }}
                    >
                      <Tag size={10} />
                      Nv.{email.level_depth}: {email.hierarchy_name}
                    </span>
                  ) : <span />}

                  {email.claimed_by_name && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.7rem',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#86efac',
                      border: '1px solid rgba(16, 185, 129, 0.3)'
                    }}>
                      <UserCheck size={11} />
                      <span>Preluat: {email.claimed_by_name}</span>
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Panou Citire Mesaj */}
      <div className="mail-reader-panel">
        {selectedEmail ? (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* BARA SUPERIOARA DE ACTIUNI COMPLETA */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 16px',
              borderBottom: '1px solid var(--border-color)',
              background: 'rgba(255,255,255,0.02)',
              gap: '10px',
              flexWrap: 'wrap'
            }}>
              {/* Grupul stang: Navigare Urmator / Anterior */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  className="btn btn-secondary"
                  onClick={handlePrev}
                  disabled={currentIndex <= 0}
                  title="Mesajul anterior"
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <ChevronLeft size={16} />
                  <span>Anteriorul</span>
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={handleNext}
                  disabled={currentIndex === -1 || currentIndex >= emails.length - 1}
                  title="Mesajul următor"
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <span>Următorul</span>
                  <ChevronRight size={16} />
                </button>

                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '6px' }}>
                  {currentIndex >= 0 ? `${currentIndex + 1} din ${emails.length}` : ''}
                </span>
              </div>

              {/* Grupul din dreapta: Ciorna / Raspunde / Restaureaza / Sterge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {selectedEmail.folder === 'DRAFTS' && (
                  <button
                    className="btn btn-primary"
                    onClick={() => onOpenCompose && onOpenCompose({
                      draftId: selectedEmail.id,
                      to: selectedEmail.recipient || '',
                      cc: selectedEmail.cc || '',
                      subject: selectedEmail.subject === '(Ciornă fără subiect)' ? '' : (selectedEmail.subject || ''),
                      bodyText: selectedEmail.body_text || '',
                      hierarchyId: selectedEmail.hierarchy_id ? String(selectedEmail.hierarchy_id) : '',
                      uploadedDocs: parsedAttachments.filter(a => a.download_token),
                      skipSignatureAutoInsert: true
                    })}
                    title="Continuă editarea și trimiterea acestei ciorne"
                    style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <FileEdit size={15} />
                    <span>Continuă Ciorna</span>
                  </button>
                )}

                {selectedEmail.folder === 'TRASH' && onRestoreEmail && (
                  <button
                    className="btn btn-primary"
                    onClick={() => onRestoreEmail(selectedEmail.id)}
                    title="Restaurează e-mailul din Coșul de gunoi"
                    style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <RotateCcw size={15} />
                    <span>Restaurează</span>
                  </button>
                )}

                <button
                  className="btn btn-secondary"
                  onClick={() => onOpenCompose && onOpenCompose({
                    to: selectedEmail.sender_email,
                    subject: `Re: ${selectedEmail.subject || ''}`,
                    hierarchyId: selectedEmail.hierarchy_id ? String(selectedEmail.hierarchy_id) : '',
                    bodyText: `\n\n--- În data de ${new Date(selectedEmail.date_received).toLocaleString('ro-RO')}, ${selectedEmail.sender_name || selectedEmail.sender_email} a scris: ---\n> ${selectedEmail.body_text || ''}`
                  })}
                  title="Răspunde expeditorului"
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  <Reply size={15} />
                  <span>Răspunde</span>
                </button>

                {onMoveEmailToFolder && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => onMoveEmailToFolder(selectedEmail.id, selectedEmail.folder === 'SPAM' ? 'INBOX' : 'SPAM')}
                    title={selectedEmail.folder === 'SPAM' ? 'Mută din Spam în Primite' : 'Marchează ca Spam'}
                    style={{ padding: '6px 10px', fontSize: '0.8rem', color: selectedEmail.folder === 'SPAM' ? '#34d399' : '#fb923c', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <ShieldAlert size={15} />
                    <span>{selectedEmail.folder === 'SPAM' ? 'Nu e Spam' : 'Spam'}</span>
                  </button>
                )}

                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    onOpenCompose && onOpenCompose({
                      to: selectedEmail.sender_email,
                      cc: selectedEmail.recipient,
                      subject: `Re: ${selectedEmail.subject || ''}`,
                      hierarchyId: selectedEmail.hierarchy_id ? String(selectedEmail.hierarchy_id) : '',
                      bodyText: `\n\n--- În data de ${new Date(selectedEmail.date_received).toLocaleString('ro-RO')}, ${selectedEmail.sender_name || selectedEmail.sender_email} a scris: ---\n> ${selectedEmail.body_text || ''}`
                    });
                  }}
                  title="Răspunde tuturor participanților"
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  <Reply size={15} style={{ strokeWidth: 2.5 }} />
                  <span>Răspunde Tuturor</span>
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={() => onOpenCompose && onOpenCompose({
                    subject: `Fwd: ${selectedEmail.subject || ''}`,
                    hierarchyId: selectedEmail.hierarchy_id ? String(selectedEmail.hierarchy_id) : '',
                    bodyText: `\n\n---------- Mesaj redirecționat ----------\nDe la: ${selectedEmail.sender_name} <${selectedEmail.sender_email}>\nData: ${new Date(selectedEmail.date_received).toLocaleString('ro-RO')}\nSubiect: ${selectedEmail.subject}\nCătre: ${selectedEmail.recipient}\n\n${selectedEmail.body_text || ''}`
                  })}
                  title="Redirecționează mesajul"
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  <Forward size={15} />
                  <span>Redirecționează</span>
                </button>

                {/* Buton Preluare / Eliberare E-mail in Echipa */}
                {onToggleClaim && (
                  <button
                    className={`btn ${selectedEmail.claimed_by_user_id === (currentUser && currentUser.id) ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onToggleClaim(selectedEmail)}
                    title={selectedEmail.claimed_by_name ? `Preluat de: ${selectedEmail.claimed_by_name}. Apasă pentru eliberare.` : 'Preia acest e-mail în lucru'}
                    style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    {selectedEmail.claimed_by_user_id ? <UserX size={15} /> : <UserCheck size={15} />}
                    <span>
                      {selectedEmail.claimed_by_user_id === (currentUser && currentUser.id)
                        ? 'Eliberează'
                        : (selectedEmail.claimed_by_name ? `Preluat (${selectedEmail.claimed_by_name})` : 'Preia')}
                    </span>
                  </button>
                )}

                {/* Buton Export .EML */}
                <a
                  href={`/api/emails/${selectedEmail.id}/eml`}
                  className="btn btn-secondary"
                  download
                  title="Descarcă mesajul complet în format standard .eml"
                  style={{ textDecoration: 'none', padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px', color: 'inherit' }}
                >
                  <FileDown size={15} />
                  <span>.EML</span>
                </a>

                <button
                  className="btn btn-secondary"
                  onClick={() => onToggleRead && onToggleRead(selectedEmail)}
                  title={selectedEmail.is_read ? 'Marchează ca necitit' : 'Marchează ca citit'}
                  style={{ padding: '6px 10px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  {selectedEmail.is_read ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>{selectedEmail.is_read ? 'Necitit' : 'Citit'}</span>
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={() => onToggleStar && onToggleStar(selectedEmail)}
                  title={selectedEmail.is_flagged ? 'Elimină marcaj' : 'Marchează important'}
                  style={{ padding: '6px 10px', fontSize: '0.8rem', color: selectedEmail.is_flagged ? '#f59e0b' : 'inherit' }}
                >
                  <Star size={15} fill={selectedEmail.is_flagged ? '#f59e0b' : 'none'} />
                </button>

                {onMoveEmailToFolder && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => onMoveEmailToFolder(selectedEmail.id, selectedEmail.folder === 'SPAM' ? 'INBOX' : 'SPAM')}
                    title={selectedEmail.folder === 'SPAM' ? 'Mută din Spam în Primite' : 'Marchează ca Spam'}
                    style={{ padding: '6px 10px', fontSize: '0.8rem', color: selectedEmail.folder === 'SPAM' ? '#34d399' : '#fb923c', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <ShieldAlert size={15} />
                    <span>{selectedEmail.folder === 'SPAM' ? 'Nu e Spam' : 'Spam'}</span>
                  </button>
                )}

                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    const isTrash = selectedEmail.folder === 'TRASH';
                    const msg = isTrash
                      ? `Sigur doriți să ștergeți DEFINITIV e-mailul: "${selectedEmail.subject}"?`
                      : `Mutați e-mailul "${selectedEmail.subject}" în Mesaje Șterse?`;
                    if (window.confirm(msg)) {
                      onDeleteEmail && onDeleteEmail(selectedEmail.id);
                    }
                  }}
                  title={selectedEmail.folder === 'TRASH' ? 'Șterge definitiv e-mailul' : 'Mută în Mesaje Șterse'}
                  style={{ padding: '6px 10px', fontSize: '0.8rem', color: '#f87171', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  <Trash2 size={15} />
                  <span>{selectedEmail.folder === 'TRASH' ? 'Șterge Definitiv' : 'Șterge'}</span>
                </button>
              </div>
            </div>

            {/* Antetul E-mailului */}
            <div className="reader-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
                <h1 className="reader-subject" style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700 }}>
                  {selectedEmail.subject || '(Fără subiect)'}
                </h1>

                {/* Selectoare Dosar si Ierarhie */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flexShrink: 0 }}>
                  {onMoveEmailToFolder && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Folder size={14} color="#34d399" />
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Dosar:</span>
                      <select
                        value={selectedEmail.folder || 'INBOX'}
                        onChange={(e) => onMoveEmailToFolder(selectedEmail.id, e.target.value)}
                        style={{ fontSize: '0.8rem', padding: '5px 8px', background: 'var(--bg-secondary)', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                      >
                        <option value="INBOX">Primite (Inbox)</option>
                        <option value="SENT">Mesaje Trimise</option>
                        <option value="DRAFTS">Ciorne</option>
                        <option value="SPAM">Spam</option>
                        <option value="TRASH">Mesaje Șterse</option>
                        {userFolders.map(f => (
                          <option key={f.id} value={f.name}>{f.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Tag size={14} color="#60a5fa" />
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Ierarhie:</span>
                    <select
                      value={selectedEmail.hierarchy_id || ''}
                      onChange={(e) => onAssignHierarchy(selectedEmail.id, e.target.value)}
                      style={{ fontSize: '0.8rem', padding: '5px 10px', background: 'var(--bg-secondary)', borderRadius: '6px', border: '1px solid var(--border-color)' }}
                    >
                      <option value="">-- Neclasificat --</option>
                      {flatHierarchy.map(node => (
                        <option key={node.id} value={node.id}>
                          {'\u00a0'.repeat((node.level_depth - 1) * 2)}[Niv. {node.level_depth}] {node.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="reader-meta-row" style={{ marginTop: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div
                  className="reader-sender-info"
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'context-menu' }}
                  onContextMenu={(e) => handleSenderContextMenu(e, selectedEmail)}
                  title="Click dreapta pe expeditor pentru a-l adăuga în Agendă"
                >
                  <div className="sender-avatar" style={{ width: '38px', height: '38px', fontSize: '1rem' }}>
                    {(selectedEmail.sender_name || selectedEmail.sender_email || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{selectedEmail.sender_name || selectedEmail.sender_email}</div>
                    <div style={{ fontSize: '0.785rem', color: 'var(--text-muted)' }}>
                      De la: <strong>{selectedEmail.sender_email}</strong> &bull; Către: <strong>{selectedEmail.recipient}</strong>
                      {selectedEmail.cc && (
                        <> &bull; CC: <strong>{selectedEmail.cc}</strong></>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={14} />
                  <span>{new Date(selectedEmail.date_received).toLocaleString('ro-RO')}</span>
                </div>
              </div>
            </div>

            {/* SECTIUNE ATASAMENTE / DOCUMENTE TRANSFORMAT CU LINK-URI */}
            {parsedAttachments.length > 0 && (
              <div style={{
                padding: '12px 20px',
                background: 'rgba(59, 130, 246, 0.06)',
                borderBottom: '1px solid rgba(59, 130, 246, 0.2)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, color: '#93c5fd' }}>
                  <Paperclip size={14} />
                  <span>Fișiere & Documente atașate ({parsedAttachments.length}):</span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {parsedAttachments.map((att, idx) => {
                    const downloadUrl = att.download_token
                      ? `/api/documents/download/${att.download_token}`
                      : (att.url || '#');

                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 12px',
                          background: 'rgba(15, 23, 42, 0.6)',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          borderRadius: '6px',
                          fontSize: '0.785rem'
                        }}
                      >
                        <Link2 size={14} color="#38bdf8" />
                        <span style={{ fontWeight: 500 }}>{att.filename || 'document.bin'}</span>
                        {att.size && (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>
                            ({(att.size / (1024 * 1024)).toFixed(2)} MB)
                          </span>
                        )}

                        {att.download_token ? (
                          <a
                            href={downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              marginLeft: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              color: '#60a5fa',
                              textDecoration: 'none',
                              fontWeight: 600
                            }}
                          >
                            <Download size={13} />
                            <span>Descarcă</span>
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Corpul E-mailului */}
            <div className="reader-body" style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
              {selectedEmail.body_html ? (
                <div
                  dangerouslySetInnerHTML={{ __html: selectedEmail.body_html }}
                  style={{
                    background: 'rgba(15, 23, 42, 0.4)',
                    padding: '24px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    lineHeight: '1.6'
                  }}
                />
              ) : (
                <div style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', lineHeight: '1.6' }}>
                  {selectedEmail.body_text || '(Mesajul nu conține text în corpul principal)'}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', padding: '20px' }}>
            <Mail size={54} style={{ opacity: 0.25, marginBottom: '16px' }} />
            <h3 style={{ margin: '0 0 8px 0', fontWeight: 600 }}>Selectați un e-mail din listă pentru a-l citi</h3>
            <p style={{ fontSize: '0.85rem', margin: 0, textAlign: 'center' }}>
              Puteți compune mesaje noi, naviga între e-mailuri, descărca documente securizate sau asigna structura ierarhică direct din bară.
            </p>
          </div>
        )}
      </div>

      {/* Meniu contextual Click Dreapta pe Expeditor */}
      {senderContextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: senderContextMenu.y,
            left: senderContextMenu.x,
            zIndex: 9999,
            background: 'var(--bg-secondary, #1e293b)',
            border: '1px solid var(--border-color, #334155)',
            borderRadius: '8px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.45)',
            minWidth: '220px',
            padding: '6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          <div style={{ padding: '6px 10px', borderBottom: '1px solid var(--border-color)', marginBottom: '4px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {senderContextMenu.name}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#60a5fa', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {senderContextMenu.email}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onAddContactFromSender) {
                onAddContactFromSender(senderContextMenu.name, senderContextMenu.email);
              }
              setSenderContextMenu(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 10px',
              borderRadius: '5px',
              background: 'transparent',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              textAlign: 'left'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
          >
            <UserPlus size={14} color="#34d399" />
            <span>Adaugă în Agendă (Address Book)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenCompose) {
                onOpenCompose({ to: `${senderContextMenu.name} <${senderContextMenu.email}>` });
              }
              setSenderContextMenu(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 10px',
              borderRadius: '5px',
              background: 'transparent',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              textAlign: 'left'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
          >
            <Mail size={14} color="#60a5fa" />
            <span>Trimite e-mail</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(senderContextMenu.email);
              setSenderContextMenu(null);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 10px',
              borderRadius: '5px',
              background: 'transparent',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              textAlign: 'left'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(59, 130, 246, 0.2)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
          >
            <Copy size={14} color="#94a3b8" />
            <span>Copiază adresa de e-mail</span>
          </button>
        </div>
      )}
    </div>
  );
}
