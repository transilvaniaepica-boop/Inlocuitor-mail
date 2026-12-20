import React, { useState, useEffect } from 'react';
import { X, Mail, Server, Send, RefreshCw, CheckCircle2, AlertCircle, Key, Lock, ShieldCheck, Filter, Plane, QrCode, Trash2, Plus, Play } from 'lucide-react';

export default function UserMailSettingsModal({ isOpen, onClose, onSaved, currentUser, userFolders = [], onReloadFolders, onReloadEmails }) {
  const [activeTab, setActiveTab] = useState('mail'); // 'mail' | 'ooo' | 'filters' | 'security'

  const [imapHost, setImapHost] = useState('mail.pbasig.ro');
  const [imapPort, setImapPort] = useState(993);
  const [imapTls, setImapTls] = useState(1);
  const [imapUser, setImapUser] = useState('');
  const [imapPass, setImapPass] = useState('');
  const [hasImapPass, setHasImapPass] = useState(false);

  const [smtpHost, setSmtpHost] = useState('mail.pbasig.ro');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(1);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [hasSmtpPass, setHasSmtpPass] = useState(false);

  // Stari Out of Office
  const [oooEnabled, setOooEnabled] = useState(false);
  const [oooSubject, setOooSubject] = useState('Răspuns automat: Absent de la birou (Out of Office)');
  const [oooMessage, setOooMessage] = useState('');
  const [oooForwardTo, setOooForwardTo] = useState('');
  const [oooStartDate, setOooStartDate] = useState('');
  const [oooEndDate, setOooEndDate] = useState('');

  // Stari Filtre & Reguli (direct in Setari)
  const [rules, setRules] = useState([]);
  const [rulePattern, setRulePattern] = useState('');
  const [ruleField, setRuleField] = useState('any');
  const [ruleFolder, setRuleFolder] = useState('SPAM');
  const [ruleApplyExisting, setRuleApplyExisting] = useState(true);

  // Stari Securitate & 2FA & Schimbare Parola
  const [twoFaEnabled, setTwoFaEnabled] = useState(false);
  const [qrData, setQrData] = useState(null);
  const [verify2FaCode, setVerify2FaCode] = useState('');
  const [pwdCurrent, setPwdCurrent] = useState('');
  const [pwd2FaCode, setPwd2FaCode] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTestingImap, setIsTestingImap] = useState(false);
  const [imapTestResult, setImapTestResult] = useState(null);
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadSettings();
      loadRules();
    }
  }, [isOpen]);

  const loadRules = async () => {
    try {
      const res = await fetch('/api/user/folder-rules', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules || []);
      }
    } catch (_) {}
  };

  const loadSettings = async () => {
    setIsLoading(true);
    setStatusMsg(null);
    setImapTestResult(null);
    setSmtpTestResult(null);
    try {
      const res = await fetch('/api/user/mail-settings', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        const s = data.settings || {};
        setImapHost(s.imap_host || 'mail.pbasig.ro');
        setImapPort(s.imap_port || 993);
        setImapTls(s.imap_tls !== undefined ? s.imap_tls : 1);
        setImapUser(s.imap_user || currentUser?.email || '');
        setHasImapPass(Boolean(s.has_imap_pass));
        setImapPass('');

        setSmtpHost(s.smtp_host || 'mail.pbasig.ro');
        setSmtpPort(s.smtp_port || 465);
        setSmtpSecure(s.smtp_secure !== undefined ? s.smtp_secure : 1);
        setSmtpUser(s.smtp_user || '');
        setHasSmtpPass(Boolean(s.has_smtp_pass));
        setSmtpPass('');

        setTwoFaEnabled(Boolean(s.two_factor_enabled));
        setOooEnabled(Boolean(s.ooo_enabled));
        setOooSubject(s.ooo_subject || 'Răspuns automat: Absent de la birou (Out of Office)');
        setOooMessage(s.ooo_message || '');
        setOooForwardTo(s.ooo_forward_to || '');
        setOooStartDate(s.ooo_start_date || '');
        setOooEndDate(s.ooo_end_date || '');
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: 'Eroare la încărcarea setărilor: ' + err.message });
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleTestImap = async () => {
    if (!imapUser.trim()) {
      setStatusMsg({ type: 'error', text: 'Introduceți adresa de e-mail / utilizatorul IMAP.' });
      return;
    }
    setIsTestingImap(true);
    setImapTestResult(null);
    try {
      const res = await fetch('/api/user/imap/test', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: imapHost,
          port: imapPort,
          tls: imapTls,
          username: imapUser.trim(),
          password: imapPass
        })
      });
      const data = await res.json();
      setImapTestResult(data);
    } catch (err) {
      setImapTestResult({ success: false, error: err.message });
    } finally {
      setIsTestingImap(false);
    }
  };

  const handleTestSmtp = async () => {
    setIsTestingSmtp(true);
    setSmtpTestResult(null);
    try {
      const res = await fetch('/api/user/smtp/test', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: smtpHost,
          port: smtpPort,
          secure: smtpSecure,
          username: smtpUser.trim() || imapUser.trim(),
          password: smtpPass || imapPass
        })
      });
      const data = await res.json();
      setSmtpTestResult(data);
    } catch (err) {
      setSmtpTestResult({ success: false, error: err.message });
    } finally {
      setIsTestingSmtp(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (activeTab === 'mail' && !imapUser.trim()) {
      setStatusMsg({ type: 'error', text: 'Completați utilizatorul IMAP (adresa dvs. de e-mail).' });
      return;
    }
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/user/mail-settings', { credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imap_host: imapHost.trim(),
          imap_port: imapPort,
          imap_tls: imapTls,
          imap_user: imapUser.trim(),
          imap_pass: imapPass,
          smtp_host: smtpHost.trim(),
          smtp_port: smtpPort,
          smtp_secure: smtpSecure,
          smtp_user: smtpUser ? smtpUser.trim() : '',
          smtp_pass: smtpPass,
          ooo_enabled: oooEnabled,
          ooo_subject: oooSubject,
          ooo_message: oooMessage,
          ooo_forward_to: oooForwardTo,
          ooo_start_date: oooStartDate,
          ooo_end_date: oooEndDate
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvare');

      if (onSaved) onSaved(activeTab === 'ooo' ? 'Setările Out of Office au fost salvate!' : 'Setările proprii de e-mail au fost salvate cu succes!');
      if (activeTab === 'mail') onClose();
      else setStatusMsg({ type: 'success', text: '✓ Setările Out of Office au fost salvate!' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!rulePattern.trim() || !ruleFolder) return;
    setStatusMsg(null);
    try {
      const folderObj = userFolders.find(f => f.name === ruleFolder);
      const res = await fetch('/api/user/folder-rules', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder_id: folderObj ? folderObj.id : null,
          folder_name: ruleFolder,
          match_pattern: rulePattern.trim(),
          match_field: ruleField,
          apply_existing: ruleApplyExisting
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvarea filtrului');
      setRulePattern('');
      loadRules();
      if (onReloadFolders) onReloadFolders();
      if (onReloadEmails) onReloadEmails();
      setStatusMsg({
        type: 'success',
        text: ruleApplyExisting && data.movedCount > 0
          ? `✓ Filtru adăugat! ${data.movedCount} mesaje existente au fost mutate automat.`
          : '✓ Filtru adăugat și activ!'
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteRule = async (id) => {
    try {
      await fetch(`/api/user/folder-rules/${id}`, { credentials: 'include', method: 'DELETE' });
      loadRules();
      if (onReloadFolders) onReloadFolders();
    } catch (_) {}
  };

  const handleSetupOwn2FA = async () => {
    setStatusMsg(null);
    try {
      const res = await fetch('/api/user/setup-2fa', { method: 'POST', credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQrData(data);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleOwn2FA = async (enable) => {
    setStatusMsg(null);
    try {
      const res = await fetch('/api/user/toggle-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ enabled: enable, token: verify2FaCode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTwoFaEnabled(data.enabled);
      setQrData(null);
      setVerify2FaCode('');
      setStatusMsg({ type: 'success', text: data.enabled ? '✓ Google 2FA activat pentru contul dvs.!' : 'Google 2FA a fost dezactivat.' });
      if (onSaved) onSaved(data.enabled ? 'Google 2FA activat!' : 'Google 2FA dezactivat.');
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  };

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setStatusMsg(null);
    if (pwdNew.length < 4) {
      setStatusMsg({ type: 'error', text: 'Noua parolă trebuie să aibă minim 4 caractere.' });
      return;
    }
    if (pwdNew !== pwdConfirm) {
      setStatusMsg({ type: 'error', text: 'Parolele noi nu coincid.' });
      return;
    }
    try {
      const res = await fetch('/api/user/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword: pwdCurrent,
          twoFactorToken: pwd2FaCode,
          newPassword: pwdNew
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPwdCurrent('');
      setPwd2FaCode('');
      setPwdNew('');
      setPwdConfirm('');
      setStatusMsg({ type: 'success', text: '✓ Parola dvs. a fost schimbată cu succes!' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '720px', width: '94%', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ background: '#2563eb', padding: '7px', borderRadius: '8px', color: '#fff', display: 'flex' }}>
              <Server size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>
                Setări Cont, Filtre &amp; Out of Office
              </h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Cont: <strong>{currentUser?.displayName || currentUser?.username}</strong>
              </span>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose} disabled={isSaving}>
            <X size={18} />
          </button>
        </div>

        {/* Tab-uri Setari */}
        <div style={{ display: 'flex', gap: '6px', padding: '10px 20px', borderBottom: '1px solid var(--border-color)', background: 'rgba(15, 23, 42, 0.35)', flexWrap: 'wrap' }}>
          <button type="button" className={`btn btn-sm ${activeTab === 'mail' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setStatusMsg(null); setActiveTab('mail'); }}>
            <Server size={14} /> Server IMAP &amp; SMTP
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'ooo' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setStatusMsg(null); setActiveTab('ooo'); }}>
            <Plane size={14} /> Out of Office {oooEnabled ? '●' : ''}
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'filters' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setStatusMsg(null); setActiveTab('filters'); }}>
            <Filter size={14} /> Filtre &amp; Reguli ({rules.length})
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'security' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { setStatusMsg(null); setActiveTab('security'); }}>
            <ShieldCheck size={14} /> 2FA &amp; Parolă
          </button>
        </div>

        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
          {statusMsg && (
            <div style={{
              padding: '10px 14px',
              borderRadius: '6px',
              marginBottom: '16px',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: statusMsg.type === 'error' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
              color: statusMsg.type === 'error' ? '#fca5a5' : '#86efac',
              border: `1px solid ${statusMsg.type === 'error' ? '#ef4444' : '#10b981'}`
            }}>
              {statusMsg.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {activeTab === 'mail' && (
          <form onSubmit={handleSave}>

          {/* SECTIUNE INCOMING IMAP */}
          <div style={{
            background: 'rgba(59, 130, 246, 0.05)',
            border: '1px solid rgba(59, 130, 246, 0.2)',
            borderRadius: '8px',
            padding: '14px',
            marginBottom: '16px'
          }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.95rem', color: '#60a5fa', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Mail size={16} />
              Incoming (Primire E-mailuri prin IMAP)
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '12px', marginBottom: '10px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Gazdă Server IMAP</label>
                <input
                  type="text"
                  required
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                  placeholder="mail.pbasig.ro"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Port & Criptare</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="number"
                    style={{ width: '80px' }}
                    value={imapPort}
                    onChange={(e) => setImapPort(e.target.value)}
                  />
                  <select
                    value={imapTls}
                    onChange={(e) => setImapTls(parseInt(e.target.value))}
                    style={{ flex: 1 }}
                  >
                    <option value={1}>SSL/TLS (993)</option>
                    <option value={0}>STARTTLS / Simplu (143)</option>
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Utilizator IMAP (Adresa Dvs. de E-mail)</label>
                <input
                  type="email"
                  required
                  value={imapUser}
                  onChange={(e) => setImapUser(e.target.value)}
                  placeholder="ex: prenume.nume@pbasig.ro"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Parolă Căsuță IMAP</label>
                <input
                  type="password"
                  value={imapPass}
                  onChange={(e) => setImapPass(e.target.value)}
                  placeholder={hasImapPass ? '•••••••• (Parolă salvată - lăsați gol pt. păstrare)' : 'Introduceți parola...'}
                />
              </div>
            </div>

            {imapTestResult && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                marginTop: '10px',
                background: imapTestResult.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: `1px solid ${imapTestResult.success ? '#10b981' : '#ef4444'}`,
                color: imapTestResult.success ? '#86efac' : '#fca5a5'
              }}>
                {imapTestResult.success ? (
                  <span>✓ Conexiune IMAP reușită! Răspuns în {imapTestResult.latencyMs} ms ({imapTestResult.mailboxCount} dosare găsite).</span>
                ) : (
                  <span>✕ Eroare conectare: {imapTestResult.error}</span>
                )}
              </div>
            )}

            <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleTestImap}
                disabled={isTestingImap || !imapUser}
                style={{ fontSize: '0.785rem', padding: '5px 12px', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <RefreshCw size={13} className={isTestingImap ? 'animate-spin' : ''} />
                <span>{isTestingImap ? 'Se testează...' : 'Testează Conexiunea IMAP'}</span>
              </button>
            </div>
          </div>

          {/* SECTIUNE OUTGOING SMTP */}
          <div style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            padding: '14px',
            marginBottom: '18px'
          }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.95rem', color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Send size={15} />
              Outgoing (Trimitere E-mailuri prin SMTP)
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '12px', marginBottom: '10px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Gazdă Server SMTP</label>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="mail.pbasig.ro"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Port & Criptare</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="number"
                    style={{ width: '80px' }}
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                  />
                  <select
                    value={smtpSecure}
                    onChange={(e) => setSmtpSecure(parseInt(e.target.value))}
                    style={{ flex: 1 }}
                  >
                    <option value={1}>SSL/TLS (465)</option>
                    <option value={0}>STARTTLS (587)</option>
                  </select>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Utilizator SMTP Expeditor</label>
                <input
                  type="text"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="Lăsați gol pentru a folosi utilizatorul IMAP"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.75rem' }}>Parolă SMTP</label>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={hasSmtpPass ? '•••••••• (Lăsați gol pt. păstrare)' : 'Lăsați gol pt. parola IMAP'}
                />
              </div>
            </div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
              Dacă lăsați parola SMTP goală, sistemul va folosi automat parola salvată la IMAP pentru expediere.
            </span>

            {smtpTestResult && (
              <div style={{
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                marginTop: '10px',
                background: smtpTestResult.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: `1px solid ${smtpTestResult.success ? '#10b981' : '#ef4444'}`,
                color: smtpTestResult.success ? '#86efac' : '#fca5a5'
              }}>
                {smtpTestResult.success ? (
                  <span>✓ Conexiune SMTP reușită! Răspuns în {smtpTestResult.latencyMs} ms. Serverul este gata pentru expediere.</span>
                ) : (
                  <span>✕ Eroare expediere SMTP: {smtpTestResult.error}</span>
                )}
              </div>
            )}

            <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleTestSmtp}
                disabled={isTestingSmtp}
                style={{ fontSize: '0.785rem', padding: '5px 12px', display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <RefreshCw size={13} className={isTestingSmtp ? 'animate-spin' : ''} />
                <span>{isTestingSmtp ? 'Se testează SMTP...' : 'Testează Conexiunea SMTP'}</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSaving}
            >
              Anulează
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSaving}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 18px' }}
            >
              <CheckCircle2 size={16} />
              <span>{isSaving ? 'Se salvează...' : 'Salvează Setările Mele'}</span>
            </button>
          </div>
        </form>
          )}

          {/* TAB 2: OUT OF OFFICE */}
          {activeTab === 'ooo' && (
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', background: oooEnabled ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255,255,255,0.03)', border: `1px solid ${oooEnabled ? '#10b981' : 'var(--border-color)'}`, borderRadius: '8px' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Activează Out of Office (Absent de la birou)</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    La primirea e-mailurilor noi, sistemul va trimite automat răspunsul și/sau va redirecționa mesajele.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={oooEnabled}
                  onChange={(e) => setOooEnabled(e.target.checked)}
                  style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Dată Început (opțional)</label>
                  <input type="date" value={oooStartDate} onChange={(e) => setOooStartDate(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Dată Sfârșit (opțional)</label>
                  <input type="date" value={oooEndDate} onChange={(e) => setOooEndDate(e.target.value)} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Redirecționare Automată către (Auto-Forward):</label>
                <input
                  type="text"
                  value={oooForwardTo}
                  onChange={(e) => setOooForwardTo(e.target.value)}
                  placeholder="coleg@pbasig.ro, inlocuitor@pbasig.ro (lăsați gol dacă nu doriți redirecționare)"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Subiect Răspuns Automat:</label>
                <input
                  type="text"
                  value={oooSubject}
                  onChange={(e) => setOooSubject(e.target.value)}
                  placeholder="Răspuns automat: Absent de la birou (Out of Office)"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontSize: '0.78rem' }}>Mesaj Răspuns Automat (Auto-Reply):</label>
                <textarea
                  rows={4}
                  value={oooMessage}
                  onChange={(e) => setOooMessage(e.target.value)}
                  placeholder="Bună ziua, sunt plecat din birou în perioada ... Pentru urgențe vă rog să contactați..."
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>Închide</button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  <CheckCircle2 size={15} />
                  <span>{isSaving ? 'Se salvează...' : 'Salvează Out of Office'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: FILTRE & REGULI MAIL */}
          {activeTab === 'filters' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Filtrați automat e-mailurile după adresă, domeniu sau subiect și trimiteți-le în <strong>Spam</strong>, <strong>Coș de gunoi</strong> sau orice dosar personal.
              </p>

              <form onSubmit={handleAddRule} style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Adresă / Domeniu / Subiect *</label>
                    <input
                      type="text"
                      required
                      value={rulePattern}
                      onChange={(e) => setRulePattern(e.target.value)}
                      placeholder="ex: promo@site.ro sau @spam.com"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Criteriu</label>
                    <select value={ruleField} onChange={(e) => setRuleField(e.target.value)}>
                      <option value="any">Oriunde (Exp./Dest./CC/Subiect)</option>
                      <option value="sender">Expeditor (From)</option>
                      <option value="recipient">Destinatar / CC</option>
                      <option value="subject">Subiect</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Mută automat în</label>
                    <select value={ruleFolder} onChange={(e) => setRuleFolder(e.target.value)}>
                      <option value="SPAM">Spam</option>
                      <option value="TRASH">Coș de gunoi (Mesaje Șterse)</option>
                      <option value="INBOX">Primite (Inbox)</option>
                      {userFolders.map(f => (
                        <option key={f.id} value={f.name}>{f.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={ruleApplyExisting} onChange={(e) => setRuleApplyExisting(e.target.checked)} />
                    <span>Aplică imediat și pe mesajele existente</span>
                  </label>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={14} /> Adaugă Filtru
                  </button>
                </div>
              </form>

              <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px' }}>Filtru</th>
                      <th style={{ padding: '8px 12px' }}>Criteriu</th>
                      <th style={{ padding: '8px 12px' }}>Destinație</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Șterge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.length === 0 ? (
                      <tr><td colSpan={4} style={{ padding: '18px', textAlign: 'center', color: 'var(--text-muted)' }}>Niciun filtru activ.</td></tr>
                    ) : (
                      rules.map(r => (
                        <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '8px 12px', fontWeight: 600, color: '#93c5fd' }}>{r.match_pattern}</td>
                          <td style={{ padding: '8px 12px' }}>{r.match_field}</td>
                          <td style={{ padding: '8px 12px' }}>{r.folder_name === 'SPAM' ? 'Spam' : (r.folder_name === 'TRASH' ? 'Coș de gunoi' : r.folder_name)}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteRule(r.id)}>
                              <Trash2 size={12} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: SECURITATE, 2FA & PAROLA */}
          {activeTab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: 'rgba(59, 130, 246, 0.06)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                      Google Authenticator (2FA): {twoFaEnabled ? <span style={{ color: '#34d399' }}>ACTIV</span> : <span style={{ color: '#fbbf24' }}>INACTIV</span>}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      Cu 2FA activat puteți să vă resetați parola oricând din ecranul de autentificare fără ajutorul administratorului.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleSetupOwn2FA}>
                      <QrCode size={14} /> {twoFaEnabled ? 'Regenerează QR' : 'Configurează 2FA (QR)'}
                    </button>
                    {twoFaEnabled && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleToggleOwn2FA(false)}>
                        Dezactivează 2FA
                      </button>
                    )}
                  </div>
                </div>

                {qrData && (
                  <div style={{ marginTop: '14px', padding: '12px', background: 'rgba(15, 23, 42, 0.6)', borderRadius: '8px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {qrData.qrCode && <img src={qrData.qrCode} alt="2FA QR" style={{ width: '130px', height: '130px', borderRadius: '6px', background: '#fff', padding: '4px' }} />}
                    <div style={{ flex: 1, minWidth: '200px' }}>
                      <div style={{ fontSize: '0.8rem', marginBottom: '6px' }}>Scanați codul QR cu Google Authenticator și introduceți codul de 6 cifre pentru activare:</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '8px' }}>Cheie manuală: <code>{qrData.secret}</code></div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          maxLength={6}
                          value={verify2FaCode}
                          onChange={(e) => setVerify2FaCode(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="000000"
                          style={{ width: '120px', textAlign: 'center', letterSpacing: '0.2em' }}
                        />
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleToggleOwn2FA(true)} disabled={verify2FaCode.length !== 6}>
                          Activează 2FA
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleChangeOwnPassword} style={{ background: 'rgba(255,255,255,0.03)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Schimbare Parolă Cont</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Parola Actuală (sau lăsați gol dacă folosiți 2FA)</label>
                    <input type="password" value={pwdCurrent} onChange={(e) => setPwdCurrent(e.target.value)} placeholder="Parola curentă..." />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>SAU Cod 2FA (6 cifre)</label>
                    <input type="text" maxLength={6} value={pwd2FaCode} onChange={(e) => setPwd2FaCode(e.target.value.replace(/[^0-9]/g, ''))} placeholder="000000" />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Parolă Nouă *</label>
                    <input type="password" required value={pwdNew} onChange={(e) => setPwdNew(e.target.value)} placeholder="Min. 4 caractere" />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.75rem' }}>Confirmă Parola Nouă *</label>
                    <input type="password" required value={pwdConfirm} onChange={(e) => setPwdConfirm(e.target.value)} placeholder="Repetați parola" />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Key size={14} /> Actualizează Parola
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
