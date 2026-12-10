import React, { useState, useEffect } from 'react';
import {
  Layers, Users, Server, FileText, Plus, Edit, Trash2,
  Check, X, QrCode, Smartphone, RefreshCw, Send, Key, ShieldCheck, Shield,
  ChevronRight, CornerDownRight, CheckCircle2, AlertTriangle,
  UserPlus, Briefcase, Tag, UserCheck
} from 'lucide-react';

export default function AdminPanel({
  hierarchyTree,
  flatHierarchy,
  onReloadHierarchy,
  onShowToast
}) {
  const [activeTab, setActiveTab] = useState('hierarchy'); // hierarchy, users, imap, security, exceptions

  // Stari pentru Exceptii de la Stergere
  const [deleteExceptions, setDeleteExceptions] = useState([]);
  const [newExceptionDomain, setNewExceptionDomain] = useState('');
  const [newExceptionDesc, setNewExceptionDesc] = useState('');

  // Stari pentru Ierarhie
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [parentIdForNew, setParentIdForNew] = useState(null);
  const [nodeName, setNodeName] = useState('');
  const [nodeCode, setNodeCode] = useState('');
  const [nodeDesc, setNodeDesc] = useState('');
  const [nodeColor, setNodeColor] = useState('#3b82f6');

  // Stari pentru Utilizatori & 2FA Google & Pozitii Ierarhice
  const [users, setUsers] = useState([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  // Campuri formular utilizator
  const [userFormUsername, setUserFormUsername] = useState('');
  const [userFormDisplayName, setUserFormDisplayName] = useState('');
  const [userFormFirstName, setUserFormFirstName] = useState('');
  const [userFormLastName, setUserFormLastName] = useState('');
  const [userFormPhone, setUserFormPhone] = useState('');
  const [userFormSignatureEmail, setUserFormSignatureEmail] = useState('');
  const [userFormEmail, setUserFormEmail] = useState('');
  const [userFormPassword, setUserFormPassword] = useState('');

  // Editare inline campuri semnatura direct in arborele ierarhic (doar admin)
  const [inlineSigUserId, setInlineSigUserId] = useState(null);
  const [inlineSigForm, setInlineSigForm] = useState({ last_name: '', first_name: '', signature_email: '', phone: '' });
  const [userFormRole, setUserFormRole] = useState('user');
  const [userFormJobTitle, setUserFormJobTitle] = useState('');
  const [userFormHierarchyId, setUserFormHierarchyId] = useState('');
  const [userFormImapUser, setUserFormImapUser] = useState('');
  const [userFormImapPass, setUserFormImapPass] = useState('');
  const [userFormImapHost, setUserFormImapHost] = useState('');
  const [userFormImapPort, setUserFormImapPort] = useState(993);
  const [userFormSmtpHost, setUserFormSmtpHost] = useState('');
  const [userFormSmtpPort, setUserFormSmtpPort] = useState(465);
  const [userFormSmtpUser, setUserFormSmtpUser] = useState('');
  const [userFormSmtpPass, setUserFormSmtpPass] = useState('');

  // Stari pentru 2FA
  const [twoFaModalOpen, setTwoFaModalOpen] = useState(false);
  const [selectedUser2FA, setSelectedUser2FA] = useState(null);
  const [twoFaData, setTwoFaData] = useState(null);
  const [verifyTestCode, setVerifyTestCode] = useState('');
  const [verifyStatus, setVerifyStatus] = useState(null);

  // Stari pentru Setari IMAP & Expediere (SMTP / HTTPS APIs)
  const [imapSettings, setImapSettings] = useState({
    host: 'mail.pbasig.ro',
    port: 993,
    tls: 1,
    username: '',
    password: '',
    mail_service_type: 'smtp',
    smtp_host: 'mail.pbasig.ro',
    smtp_port: 465,
    smtp_secure: 1,
    smtp_user: '',
    smtp_pass: '',
    resend_api_key: '',
    brevo_api_key: '',
    api_sender_email: '',
    auto_sync: 1,
    sync_interval: 5
  });
  const [imapTestResult, setImapTestResult] = useState(null);
  const [isTestingImap, setIsTestingImap] = useState(false);
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState(null);

  // Stare Parola Admin
  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  // Stare Semnatura Globala & pe Nivele Ierarhice
  const [globalSignature, setGlobalSignature] = useState('');
  const [hierarchySignatures, setHierarchySignatures] = useState({});
  const [selectedSigNodeId, setSelectedSigNodeId] = useState('global');
  const [isSavingSig, setIsSavingSig] = useState(false);

  useEffect(() => {
    fetchUsers();
    fetchImapSettings();
    fetchDeleteExceptions();
    fetchGlobalSignature();
  }, []);

  const fetchGlobalSignature = async () => {
    try {
      const res = await fetch('/api/admin/signature', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setGlobalSignature(data.signature || '');
        setHierarchySignatures(data.hierarchySignatures || {});
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveCurrentScopeSignature = async (e) => {
    if (e) e.preventDefault();
    setIsSavingSig(true);
    try {
      const payload = selectedSigNodeId === 'global'
        ? { signature: globalSignature }
        : { hierarchyId: selectedSigNodeId, signature: hierarchySignatures[selectedSigNodeId] || '' };

      const res = await fetch('/api/admin/signature', {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvare semnătură');
      onShowToast(data.message || 'Semnătura a fost salvată!', 'success');
      if (onReloadHierarchy) onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    } finally {
      setIsSavingSig(false);
    }
  };

  const handleSaveAllSignatures = async () => {
    setIsSavingSig(true);
    try {
      const res = await fetch('/api/admin/signature', {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signature: globalSignature,
          hierarchySignatures
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvarea semnăturilor');
      onShowToast('Toate modelele de semnătură (globală și pe nivele) au fost salvate!', 'success');
      if (onReloadHierarchy) onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    } finally {
      setIsSavingSig(false);
    }
  };

  const handleResetNodeSignature = async (nodeId) => {
    setHierarchySignatures(prev => {
      const next = { ...prev };
      delete next[nodeId];
      return next;
    });
    try {
      const res = await fetch('/api/admin/signature', {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hierarchyId: nodeId, signature: '' })
      });
      if (res.ok) {
        onShowToast('Semnătura nivelului a fost resetată la modelul moștenit/global.', 'info');
        if (onReloadHierarchy) onReloadHierarchy();
      }
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const fetchDeleteExceptions = async () => {
    try {
      const res = await fetch('/api/admin/delete-exceptions', { credentials: 'include' });
      const data = await res.json();
      if (res.ok) setDeleteExceptions(data.exceptions || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddException = async (e) => {
    e.preventDefault();
    if (!newExceptionDomain.trim()) return;
    try {
      const res = await fetch('/api/admin/delete-exceptions', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: newExceptionDomain.trim(), description: newExceptionDesc.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la adăugare');
      onShowToast(`Domeniul "${data.domain}" a fost adăugat la excepții.`, 'success');
      setNewExceptionDomain('');
      setNewExceptionDesc('');
      fetchDeleteExceptions();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleDeleteException = async (exception) => {
    if (!window.confirm(`Sunteți sigur că doriți să eliminați domeniul "${exception.domain}" din excepții?\n\nMailurile de la acest domeniu vor fi șterse și din serverul IMAP la ștergerea locală.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/delete-exceptions/${exception.id}`, {
        credentials: 'include',
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Eroare la eliminarea excepției');
      onShowToast(`Domeniul "${exception.domain}" a fost eliminat din excepții.`, 'success');
      fetchDeleteExceptions();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/admin/users', { credentials: 'include' });
      const data = await res.json();
      if (res.ok) setUsers(data.users || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchImapSettings = async () => {
    try {
      const res = await fetch('/api/settings/mail', { credentials: 'include' });
      const data = await res.json();
      const s = data.settings || data;
      if (res.ok) setImapSettings(prev => ({ ...prev, ...s }));
    } catch (err) {
      console.error(err);
    }
  };

  // --- Handlers Utilizatori & Pozitii Ierarhice ---
  const handleOpenAddUser = (preselectedHierarchyId = '') => {
    setEditingUser(null);
    setUserFormUsername('');
    setUserFormDisplayName('');
    setUserFormFirstName('');
    setUserFormLastName('');
    setUserFormPhone('');
    setUserFormSignatureEmail('');
    setUserFormEmail('');
    setUserFormPassword('');
    setUserFormRole('user');
    setUserFormJobTitle('');
    setUserFormHierarchyId(preselectedHierarchyId ? String(preselectedHierarchyId) : '');
    setUserFormImapHost('');
    setUserFormImapPort(993);
    setUserFormImapUser('');
    setUserFormImapPass('');
    setUserFormSmtpHost('');
    setUserFormSmtpPort(465);
    setUserFormSmtpUser('');
    setUserFormSmtpPass('');
    setUserModalOpen(true);
  };

  const handleOpenEditUser = (user) => {
    setEditingUser(user);
    setUserFormUsername(user.username);
    setUserFormDisplayName(user.display_name);
    setUserFormFirstName(user.first_name || '');
    setUserFormLastName(user.last_name || '');
    setUserFormPhone(user.phone || '');
    setUserFormSignatureEmail(user.signature_email || user.email || '');
    setUserFormEmail(user.email || '');
    setUserFormPassword('');
    setUserFormRole(user.role || 'user');
    setUserFormJobTitle(user.job_title || '');
    setUserFormHierarchyId(user.hierarchy_id ? String(user.hierarchy_id) : '');
    setUserFormImapHost(user.imap_host || '');
    setUserFormImapPort(user.imap_port || 993);
    setUserFormImapUser(user.imap_user || '');
    setUserFormImapPass('');
    setUserFormSmtpHost(user.smtp_host || '');
    setUserFormSmtpPort(user.smtp_port || 465);
    setUserFormSmtpUser(user.smtp_user || '');
    setUserFormSmtpPass('');
    setUserModalOpen(true);
  };

  const handleOpenInlineSigProfile = (u) => {
    if (inlineSigUserId === u.id) {
      setInlineSigUserId(null);
      return;
    }
    setInlineSigUserId(u.id);
    setInlineSigForm({
      last_name: u.last_name || '',
      first_name: u.first_name || '',
      signature_email: u.signature_email || u.email || '',
      phone: u.phone || ''
    });
  };

  const handleSaveInlineSigProfile = async (e, userId) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/admin/users/${userId}/signature-profile`, {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inlineSigForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la salvare');
      onShowToast('Datele de semnătură (Nume, Prenume, Mail, Telefon) au fost salvate!', 'success');
      setInlineSigUserId(null);
      fetchUsers();
      if (onReloadHierarchy) onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    try {
      if (editingUser) {
        // Editare
        const res = await fetch(`/api/admin/users/${editingUser.id}`, {
          credentials: 'include',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            display_name: userFormDisplayName,
            first_name: userFormFirstName,
            last_name: userFormLastName,
            phone: userFormPhone,
            signature_email: userFormSignatureEmail,
            email: userFormEmail,
            role: userFormRole,
            job_title: userFormJobTitle,
            hierarchy_id: userFormHierarchyId,
            imap_host: userFormImapHost,
            imap_port: userFormImapPort,
            imap_user: userFormImapUser,
            imap_pass: userFormImapPass,
            smtp_host: userFormSmtpHost,
            smtp_port: userFormSmtpPort,
            smtp_user: userFormSmtpUser,
            smtp_pass: userFormSmtpPass,
            password: userFormPassword
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Eroare la actualizarea utilizatorului');
        onShowToast('Utilizatorul și setările sale de e-mail au fost actualizate!', 'success');
      } else {
        // Adaugare utilizator nou
        const res = await fetch('/api/admin/users', {
          credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: userFormUsername,
            display_name: userFormDisplayName,
            first_name: userFormFirstName,
            last_name: userFormLastName,
            phone: userFormPhone,
            signature_email: userFormSignatureEmail,
            email: userFormEmail,
            password: userFormPassword,
            role: userFormRole,
            job_title: userFormJobTitle,
            hierarchy_id: userFormHierarchyId,
            imap_host: userFormImapHost,
            imap_port: userFormImapPort,
            imap_user: userFormImapUser,
            imap_pass: userFormImapPass,
            smtp_host: userFormSmtpHost,
            smtp_port: userFormSmtpPort,
            smtp_user: userFormSmtpUser,
            smtp_pass: userFormSmtpPass
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Eroare la adăugarea utilizatorului');
        onShowToast(`Utilizatorul "${userFormDisplayName}" a fost adăugat cu succes pe poziția selectată!`, 'success');
      }

      setUserModalOpen(false);
      fetchUsers();
      onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Sunteți sigur că doriți să ștergeți utilizatorul "${user.display_name}"?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { credentials: 'include', method: 'DELETE' });
      if (!res.ok) throw new Error('Eroare la ștergerea utilizatorului');
      onShowToast('Utilizatorul a fost șters.', 'success');
      fetchUsers();
      onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  // --- Handlers Ierarhie ---
  const handleOpenAddRoot = () => {
    setEditingNode(null);
    setParentIdForNew(null);
    setNodeName('');
    setNodeCode('');
    setNodeDesc('');
    setNodeColor('#3b82f6');
    setNodeModalOpen(true);
  };

  const handleOpenAddChild = (parentNode) => {
    setEditingNode(null);
    setParentIdForNew(parentNode.id);
    setNodeName('');
    setNodeCode('');
    setNodeDesc('');
    setNodeColor(parentNode.color || '#3b82f6');
    setNodeModalOpen(true);
  };

  const handleOpenEditNode = (node) => {
    setEditingNode(node);
    setParentIdForNew(node.parent_id);
    setNodeName(node.name);
    setNodeCode(node.code || '');
    setNodeDesc(node.description || '');
    setNodeColor(node.color || '#3b82f6');
    setNodeModalOpen(true);
  };

  const handleSaveNode = async (e) => {
    e.preventDefault();
    try {
      if (editingNode) {
        const res = await fetch(`/api/hierarchy/${editingNode.id}`, {
          credentials: 'include',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nodeName,
            code: nodeCode,
            description: nodeDesc,
            color: nodeColor
          })
        });
        if (!res.ok) throw new Error('Eroare la actualizarea denumirii');
        onShowToast('Denumire nivel actualizată cu succes!', 'success');
      } else {
        const res = await fetch('/api/hierarchy', {
          credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            parent_id: parentIdForNew,
            name: nodeName,
            code: nodeCode,
            description: nodeDesc,
            color: nodeColor
          })
        });
        if (!res.ok) throw new Error('Eroare la adăugarea nivelului');
        onShowToast('Nivel ierarhic adăugat cu succes!', 'success');
      }

      setNodeModalOpen(false);
      onReloadHierarchy();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleDeleteNode = async (node) => {
    if (!window.confirm(`Sunteți sigur că doriți să ștergeți "${node.name}" și TOATE subnivelele sale?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/hierarchy/${node.id}`, { credentials: 'include', method: 'DELETE' });
      if (!res.ok) throw new Error('Eroare la ștergerea nivelului');
      onShowToast(`Nivelul și subnivelele au fost șterse.`, 'success');
      onReloadHierarchy();
      fetchUsers();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  // --- Handlers 2FA Google ---
  const handleSetup2FA = async (user) => {
    setSelectedUser2FA(user);
    setVerifyTestCode('');
    setVerifyStatus(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/setup-2fa`, { credentials: 'include', method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTwoFaData(data);
      setTwoFaModalOpen(true);
    } catch (err) {
      onShowToast('Eroare la configurare 2FA: ' + err.message, 'error');
    }
  };

  const handleToggle2FA = async (userId, newStatus) => {
    try {
      const res = await fetch(`/api/admin/users/${userId}/toggle-2fa`, {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: newStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onShowToast(`Google 2FA a fost ${newStatus ? 'activat' : 'dezactivat'}.`, 'success');
      fetchUsers();
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  const handleTest2FACode = async () => {
    if (!verifyTestCode || verifyTestCode.length !== 6) return;
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verifyTestCode })
      });
      if (res.ok) {
        setVerifyStatus({ ok: true, msg: 'Cod valid! Sincronizat corect.' });
      } else {
        setVerifyStatus({ ok: false, msg: 'Cod invalid sau expirat.' });
      }
    } catch (err) {
      setVerifyStatus({ ok: false, msg: err.message });
    }
  };

  // --- Handlers IMAP ---
  const handleTestImap = async () => {
    setIsTestingImap(true);
    setImapTestResult(null);
    try {
      const res = await fetch('/api/imap/test', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(imapSettings)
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
      const res = await fetch('/api/smtp/test', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(imapSettings)
      });
      const data = await res.json();
      setSmtpTestResult(data);
    } catch (err) {
      setSmtpTestResult({ success: false, error: err.message });
    } finally {
      setIsTestingSmtp(false);
    }
  };

  const handleSaveImap = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/settings/mail', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(imapSettings)
      });
      if (!res.ok) throw new Error('Eroare la salvarea setărilor IMAP');
      onShowToast('Setările de corespondență (Incoming IMAP & Outgoing SMTP) au fost salvate cu succes!', 'success');
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  // --- Handler Schimbare Parola Admin ---
  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/change-password', {
        credentials: 'include',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: currentAdminPass,
          newPassword: newAdminPass
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onShowToast('Parola dedicată de administrare a fost schimbată cu succes!', 'success');
      setCurrentAdminPass('');
      setNewAdminPass('');
    } catch (err) {
      onShowToast(err.message, 'error');
    }
  };

  // Randare recursiva a nodurilor de ierarhie in panoul de administrare
  const renderAdminHierarchyTree = (nodes, depth = 1) => {
    if (!nodes || nodes.length === 0) return null;

    return nodes.map(node => (
      <div key={node.id} style={{ marginBottom: '10px' }}>
        <div
          className="hierarchy-node-card"
          style={{ marginLeft: `${(depth - 1) * 28}px`, borderLeft: `4px solid ${node.color || '#3b82f6'}` }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span
              className="level-badge"
              style={{
                backgroundColor: `${node.color || '#3b82f6'}30`,
                color: node.color || '#93c5fd',
                fontSize: '0.75rem',
                padding: '2px 8px'
              }}
            >
              Nivelul {node.level_depth}
            </span>

            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px' }}>
                {node.name}
                {node.code && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                    [{node.code}]
                  </span>
                )}
              </div>

              {node.description && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {node.description}
                </div>
              )}

              {/* Utilizatori asignati pe acest nivel (cu editare rapida date semnatura Nume, Prenume, Mail, Telefon) */}
              {node.users && node.users.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <Users size={12} style={{ color: '#a5b4fc' }} />
                    <span style={{ fontSize: '0.725rem', color: '#cbd5e1' }}>Membri (click pt Nume/Prenume/Mail/Tel semnătură):</span>
                    {node.users.map(u => {
                      const hasSigDetails = u.last_name || u.first_name || u.phone || u.signature_email;
                      return (
                        <button
                          type="button"
                          key={u.id}
                          onClick={() => handleOpenInlineSigProfile(u)}
                          title="Editează Nume, Prenume, Mail și Telefon pentru semnătură (doar admin)"
                          style={{
                            background: inlineSigUserId === u.id ? 'rgba(59, 130, 246, 0.3)' : 'rgba(99, 102, 241, 0.15)',
                            border: `1px solid ${inlineSigUserId === u.id ? '#60a5fa' : 'rgba(99, 102, 241, 0.35)'}`,
                            color: '#e0e7ff',
                            padding: '3px 8px',
                            borderRadius: '5px',
                            fontSize: '0.74rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            cursor: 'pointer'
                          }}
                        >
                          <strong>{u.display_name}</strong>
                          {u.job_title && <span style={{ opacity: 0.75 }}>({u.job_title})</span>}
                          {hasSigDetails && (
                            <span style={{ fontSize: '0.68rem', color: '#86efac' }}>
                              ✓ {[u.last_name, u.first_name].filter(Boolean).join(' ') || ''}{u.phone ? ` • ${u.phone}` : ''}
                            </span>
                          )}
                          <Edit size={11} style={{ opacity: 0.8 }} />
                        </button>
                      );
                    })}
                  </div>

                  {/* Formular inline exclusiv Admin pt Nume, Prenume, Mail si Telefon pt utilizatorul selectat din nivel */}
                  {node.users.some(u => u.id === inlineSigUserId) && (
                    <form
                      onSubmit={(e) => handleSaveInlineSigProfile(e, inlineSigUserId)}
                      style={{
                        background: 'rgba(15, 23, 42, 0.85)',
                        border: '1px solid rgba(59, 130, 246, 0.4)',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        marginTop: '4px'
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#93c5fd', marginBottom: '8px' }}>
                        Date personale pentru semnătură (editabile exclusiv din Administrare):
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))', gap: '8px', alignItems: 'end' }}>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '0.7rem' }}>Nume</label>
                          <input
                            type="text"
                            value={inlineSigForm.last_name}
                            onChange={(e) => setInlineSigForm({ ...inlineSigForm, last_name: e.target.value })}
                            placeholder="ex: Popescu"
                            style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '0.7rem' }}>Prenume</label>
                          <input
                            type="text"
                            value={inlineSigForm.first_name}
                            onChange={(e) => setInlineSigForm({ ...inlineSigForm, first_name: e.target.value })}
                            placeholder="ex: Ion"
                            style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '0.7rem' }}>Mail (Semnătură)</label>
                          <input
                            type="email"
                            value={inlineSigForm.signature_email}
                            onChange={(e) => setInlineSigForm({ ...inlineSigForm, signature_email: e.target.value })}
                            placeholder="ion@pbasig.ro"
                            style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label" style={{ fontSize: '0.7rem' }}>Telefon</label>
                          <input
                            type="text"
                            value={inlineSigForm.phone}
                            onChange={(e) => setInlineSigForm({ ...inlineSigForm, phone: e.target.value })}
                            placeholder="07xx xxx xxx"
                            style={{ padding: '5px 8px', fontSize: '0.8rem' }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '8px' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInlineSigUserId(null)}>
                          Închide
                        </button>
                        <button type="submit" className="btn btn-primary btn-sm">
                          Salvează Date Semnătură
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginRight: '6px' }}>
              {node.total_emails} email-uri
            </span>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenAddUser(node.id)}
              title="Adaugă un utilizator direct pe această poziție ierarhică"
              style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#93c5fd' }}
            >
              <UserPlus size={13} />
              + User pe acest nivel
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenAddChild(node)}
              title="Adaugă un subnivel sub acest nod"
            >
              <Plus size={14} />
              + Subnivel (Nv.{node.level_depth + 1})
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleOpenEditNode(node)}
              title="Editează denumirea sau proprietățile"
            >
              <Edit size={14} />
              Editează
            </button>

            <button
              className="btn btn-danger btn-sm"
              onClick={() => handleDeleteNode(node)}
              title="Șterge nivelul și toate subnivelele sale"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        {node.children && node.children.length > 0 && (
          <div>
            {renderAdminHierarchyTree(node.children, depth + 1)}
          </div>
        )}
      </div>
    ));
  };

  return (
    <div className="admin-view">
      {/* Bara de Navigare Admin */}
      <div className="admin-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ShieldCheck size={24} style={{ color: '#818cf8' }} />
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Panou de Administrare</h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Sesiune securizată cu parolă separată
            </span>
          </div>
        </div>

        <div className="admin-nav-tabs">
          <button
            className={`admin-tab ${activeTab === 'hierarchy' ? 'active' : ''}`}
            onClick={() => setActiveTab('hierarchy')}
          >
            <Layers size={16} />
            Arbore Ierarhic & Utilizatori
          </button>

          <button
            className={`admin-tab ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <Users size={16} />
            Gestiune Utilizatori & 2FA
          </button>

          <button
            className={`admin-tab ${activeTab === 'imap' ? 'active' : ''}`}
            onClick={() => setActiveTab('imap')}
          >
            <Server size={16} />
            Configurare IMAP
          </button>

          <button
            className={`admin-tab ${activeTab === 'security' ? 'active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <Key size={16} />
            Securitate Parolă Admin
          </button>

          <button
            className={`admin-tab ${activeTab === 'exceptions' ? 'active' : ''}`}
            onClick={() => setActiveTab('exceptions')}
          >
            <Shield size={16} />
            Excepții de la ștergere
          </button>

          <button
            className={`admin-tab ${activeTab === 'signature' ? 'active' : ''}`}
            onClick={() => setActiveTab('signature')}
          >
            <FileText size={16} />
            Semnătură Globală
          </button>
        </div>
      </div>

      {/* Corpul Tab-ului Curent */}
      <div className="admin-body">
        {/* TAB 1: ARBORE IERARHIC NELIMITAT */}
        {activeTab === 'hierarchy' && (
          <div className="hierarchy-manager">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Configurare Structuri Ierarhice & Membri</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Puteți adăuga un număr <strong>nelimitat de nivele</strong> (Rădăcină &rarr; Subnivel &rarr; Sub-subnivel etc.) și puteți plasa utilizatori pe oricare dintre aceste poziții.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button className="btn btn-secondary" onClick={() => handleOpenAddUser('')}>
                  <UserPlus size={16} />
                  + Adaugă Utilizator
                </button>
                <button className="btn btn-primary" onClick={handleOpenAddRoot}>
                  <Plus size={16} />
                  + Adaugă Nivel Rădăcină (Nivel 1)
                </button>
              </div>
            </div>

            {hierarchyTree && hierarchyTree.length > 0 ? (
              <div>{renderAdminHierarchyTree(hierarchyTree, 1)}</div>
            ) : (
              <div style={{ padding: '40px', background: 'var(--bg-secondary)', borderRadius: '8px', textAlign: 'center' }}>
                <Layers size={40} style={{ opacity: 0.3, marginBottom: '12px' }} />
                <h4>Niciun nivel ierarhic definit</h4>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Creați prima structură apăsând butonul "+ Adaugă Nivel Rădăcină".
                </p>
                <button className="btn btn-primary" onClick={handleOpenAddRoot}>
                  + Adaugă Primul Nivel
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: UTILIZATORI & POZITII IERARHICE & 2FA */}
        {activeTab === 'users' && (
          <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Gestiune Utilizatori pe Poziții Ierarhice</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Creați conturi, asociați-le la nivele ierarhice specifice și configurați autentificarea 2FA Google.
                </p>
              </div>

              <button className="btn btn-primary" onClick={() => handleOpenAddUser('')}>
                <UserPlus size={16} />
                + Adaugă Utilizator Nou
              </button>
            </div>

            <div style={{ background: 'var(--bg-secondary)', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(15, 23, 42, 0.4)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '14px 20px' }}>Utilizator & Funcție</th>
                    <th style={{ padding: '14px 20px' }}>Poziție în Ierarhie</th>
                    <th style={{ padding: '14px 20px' }}>Rol</th>
                    <th style={{ padding: '14px 20px' }}>Google 2FA</th>
                    <th style={{ padding: '14px 20px', textAlign: 'right' }}>Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 600, color: '#f8fafc' }}>{u.display_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          @{u.username} &bull; {u.email || 'fără email'}
                        </div>
                        {u.job_title && (
                          <div style={{ fontSize: '0.75rem', color: '#93c5fd', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Briefcase size={12} />
                            {u.job_title}
                          </div>
                        )}
                        {u.imap_user && (
                          <div style={{ fontSize: '0.725rem', color: '#34d399', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            📬 IMAP: {u.imap_user} {u.has_imap_pass ? '✓' : ''}
                          </div>
                        )}
                        {u.smtp_user ? (
                          <div style={{ fontSize: '0.725rem', color: '#60a5fa', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            📤 SMTP: {u.smtp_user} {u.has_smtp_pass ? '✓' : ''}
                          </div>
                        ) : (
                          u.imap_user && (
                            <div style={{ fontSize: '0.725rem', color: '#94a3b8', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              📤 SMTP: {u.imap_user} (din IMAP)
                            </div>
                          )
                        )}
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        {u.hierarchy_name ? (
                          <span
                            className="hierarchy-tag"
                            style={{
                              backgroundColor: `${u.hierarchy_color || '#3b82f6'}20`,
                              color: u.hierarchy_color || '#60a5fa',
                              border: `1px solid ${u.hierarchy_color || '#3b82f6'}40`,
                              fontSize: '0.75rem'
                            }}
                          >
                            <Tag size={11} />
                            [Nivel {u.level_depth}] {u.hierarchy_name}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontStyle: 'italic' }}>
                            -- Neasignat în ierarhie --
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ textTransform: 'capitalize', background: 'rgba(148, 163, 184, 0.1)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>
                          {u.role}
                        </span>
                      </td>

                      <td style={{ padding: '14px 20px' }}>
                        {u.two_factor_enabled ? (
                          <span style={{ color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.8rem' }}>
                            <CheckCircle2 size={15} />
                            Activat (Google 2FA)
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            Dezactivat
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleOpenEditUser(u)}
                            title="Editează datele sau schimbă poziția ierarhică"
                          >
                            <Edit size={13} />
                            Editează
                          </button>

                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleSetup2FA(u)}
                            title="Configurează Google Authenticator"
                          >
                            <QrCode size={13} />
                            2FA QR
                          </button>

                          <button
                            className={`btn btn-sm ${u.two_factor_enabled ? 'btn-danger' : 'btn-primary'}`}
                            onClick={() => handleToggle2FA(u.id, !u.two_factor_enabled)}
                          >
                            {u.two_factor_enabled ? 'Dezactivare' : 'Activare'}
                          </button>

                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteUser(u)}
                            title="Șterge utilizatorul"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: CONFIGURARE IMAP */}
        {activeTab === 'imap' && (
          <div style={{ maxWidth: '750px', margin: '0 auto' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Setări Server IMAP</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '24px' }}>
              Configurați serverul de mail pentru preluarea automată a e-mailurilor prin protocolul securizat IMAP.
            </p>

            <form onSubmit={handleSaveImap} style={{ background: 'var(--bg-secondary)', padding: '24px', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Gazdă Server IMAP (Host)</label>
                  <input
                    type="text"
                    required
                    value={imapSettings.host || ''}
                    onChange={(e) => setImapSettings({ ...imapSettings, host: e.target.value })}
                    placeholder="mail.domeniu.ro"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Port IMAP (SSL/TLS)</label>
                  <input
                    type="number"
                    required
                    value={imapSettings.port || 993}
                    onChange={(e) => setImapSettings({ ...imapSettings, port: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Utilizator IMAP / Căsuță E-mail</label>
                  <input
                    type="text"
                    required
                    value={imapSettings.username || ''}
                    onChange={(e) => setImapSettings({ ...imapSettings, username: e.target.value })}
                    placeholder="office@domeniu.ro"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Parolă IMAP</label>
                  <input
                    type="password"
                    value={imapSettings.password || ''}
                    onChange={(e) => setImapSettings({ ...imapSettings, password: e.target.value })}
                    placeholder="Introduceți parola..."
                  />
                </div>
              </div>

              {imapTestResult && (
                <div style={{
                  padding: '12px 16px',
                  borderRadius: '6px',
                  fontSize: '0.85rem',
                  background: imapTestResult.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  border: `1px solid ${imapTestResult.success ? '#10b981' : '#ef4444'}`,
                  color: imapTestResult.success ? '#a7f3d0' : '#fca5a5'
                }}>
                  {imapTestResult.success ? (
                    <div>
                      <strong>Conexiune IMAP reușită!</strong> Timp de răspuns: {imapTestResult.latencyMs} ms &bull; Dosare găsite: {imapTestResult.mailboxCount}
                    </div>
                  ) : (
                    <div>
                      <strong>Eroare conexiune:</strong> {imapTestResult.error}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleTestImap}
                  disabled={isTestingImap}
                >
                  <RefreshCw size={15} className={isTestingImap ? 'animate-spin' : ''} />
                  {isTestingImap ? 'Se testează...' : 'Testează Conexiunea IMAP (Incoming)'}
                </button>
              </div>

              {/* SECTIUNE EXPEDIERE (OUTGOING: SMTP SAU HTTPS API) */}
              <div style={{ margin: "24px 0 16px 0", borderTop: "1px solid var(--border-color)", paddingTop: "18px" }}>
                <h4 style={{ margin: "0 0 6px 0", fontSize: "1rem", color: "#60a5fa", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Send size={16} />
                  Configurare Expediere Mesaje (Outgoing - SMTP / HTTPS API)
                </h4>
                <p style={{ margin: "0 0 14px 0", fontSize: "0.785rem", color: "var(--text-muted)" }}>
                  Alegeți modul de trimitere a e-mailurilor și documentelor ca link-uri securizate. Pe platforme cloud precum Render (Free Tier), se recomandă HTTPS API (Resend / Brevo) deoarece porturile SMTP clasice pot fi blocate.
                </p>

                <div className="form-group" style={{ marginBottom: "16px" }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Metodă de Expediere</label>
                  <select
                    value={imapSettings.mail_service_type || "smtp"}
                    onChange={(e) => setImapSettings({ ...imapSettings, mail_service_type: e.target.value })}
                    style={{ fontWeight: 500 }}
                  >
                    <option value="smtp">SMTP Clasic (Host, Port, SSL/TLS)</option>
                    <option value="resend">Resend API (HTTPS Port 443 - Recomandat pt Render)</option>
                    <option value="brevo">Brevo API / Sendinblue (HTTPS Port 443)</option>
                  </select>
                </div>

                {/* DACA METODA ESTE SMTP CLASIC */}
                {(imapSettings.mail_service_type === 'smtp' || !imapSettings.mail_service_type) && (
                  <div style={{ background: "rgba(255,255,255,0.03)", padding: "14px", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "16px" }}>
                      <div className="form-group">
                        <label className="form-label">Gazdă SMTP (Server de trimitere)</label>
                        <input
                          type="text"
                          value={imapSettings.smtp_host || ""}
                          onChange={(e) => setImapSettings({ ...imapSettings, smtp_host: e.target.value })}
                          placeholder="mail.pbasig.ro"
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Port SMTP & Securitate</label>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <input
                            type="number"
                            style={{ width: "90px" }}
                            value={imapSettings.smtp_port || 465}
                            onChange={(e) => setImapSettings({ ...imapSettings, smtp_port: e.target.value })}
                          />
                          <select
                            value={imapSettings.smtp_secure !== undefined ? imapSettings.smtp_secure : 1}
                            onChange={(e) => setImapSettings({ ...imapSettings, smtp_secure: parseInt(e.target.value) })}
                          >
                            <option value={1}>SSL / TLS (Port 465)</option>
                            <option value={0}>STARTTLS (Port 587)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "12px" }}>
                      <div className="form-group">
                        <label className="form-label">Utilizator SMTP (Email Expeditor)</label>
                        <input
                          type="text"
                          value={imapSettings.smtp_user || ""}
                          onChange={(e) => setImapSettings({ ...imapSettings, smtp_user: e.target.value })}
                          placeholder="office@domeniu.ro"
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Parolă SMTP</label>
                        <input
                          type="password"
                          value={imapSettings.smtp_pass || ""}
                          onChange={(e) => setImapSettings({ ...imapSettings, smtp_pass: e.target.value })}
                          placeholder="Lăsați gol pentru a păstra parola actuală..."
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* DACA METODA ESTE RESEND API */}
                {imapSettings.mail_service_type === 'resend' && (
                  <div style={{ background: "rgba(59, 130, 246, 0.05)", padding: "14px", borderRadius: "8px", border: "1px solid rgba(59, 130, 246, 0.2)" }}>
                    <div className="form-group" style={{ marginBottom: "12px" }}>
                      <label className="form-label">Resend API Key (re_...)</label>
                      <input
                        type="password"
                        value={imapSettings.resend_api_key || ""}
                        onChange={(e) => setImapSettings({ ...imapSettings, resend_api_key: e.target.value })}
                        placeholder={imapSettings.has_resend_key ? "•••••••••••••••• (Cheia este setată. Lăsați gol pt neschimbat)" : "re_123456789..."}
                      />
                      <small style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "4px", display: "block" }}>
                        Obțineți o cheie gratuită de la <a href="https://resend.com" target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>resend.com</a>.
                      </small>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Email Expeditor (From Address)</label>
                      <input
                        type="text"
                        value={imapSettings.api_sender_email || ""}
                        onChange={(e) => setImapSettings({ ...imapSettings, api_sender_email: e.target.value })}
                        placeholder="onboarding@resend.dev sau contact@domeniul-tau.ro"
                      />
                      <small style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "4px", display: "block" }}>
                        Dacă nu aveți domeniu verificat în Resend, folosiți <code>onboarding@resend.dev</code> (pentru teste către propriul cont) sau introduceți adresa domeniului verificat.
                      </small>
                    </div>
                  </div>
                )}

                {/* DACA METODA ESTE BREVO API */}
                {imapSettings.mail_service_type === 'brevo' && (
                  <div style={{ background: "rgba(16, 185, 129, 0.05)", padding: "14px", borderRadius: "8px", border: "1px solid rgba(16, 185, 129, 0.2)" }}>
                    <div className="form-group" style={{ marginBottom: "12px" }}>
                      <label className="form-label">Brevo API Key (xkeysib-...)</label>
                      <input
                        type="password"
                        value={imapSettings.brevo_api_key || ""}
                        onChange={(e) => setImapSettings({ ...imapSettings, brevo_api_key: e.target.value })}
                        placeholder={imapSettings.has_brevo_key ? "•••••••••••••••• (Cheia este setată. Lăsați gol pt neschimbat)" : "xkeysib-..."}
                      />
                      <small style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "4px", display: "block" }}>
                        Generați o cheie API v3 din contul Brevo (Sendinblue) la Settings &gt; SMTP &amp; API.
                      </small>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Email Expeditor Verificat Brevo (Sender Email)</label>
                      <input
                        type="text"
                        value={imapSettings.api_sender_email || ""}
                        onChange={(e) => setImapSettings({ ...imapSettings, api_sender_email: e.target.value })}
                        placeholder="office@domeniu.ro"
                      />
                      <small style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "4px", display: "block" }}>
                        Trebuie să fie o adresă sau un domeniu validat în panoul Brevo la Send &gt; Senders &amp; IP.
                      </small>
                    </div>
                  </div>
                )}

                {smtpTestResult && (
                  <div style={{
                    padding: "10px 14px",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    marginTop: "12px",
                    background: smtpTestResult.success ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                    border: "1px solid " + (smtpTestResult.success ? "#10b981" : "#ef4444"),
                    color: smtpTestResult.success ? "#a7f3d0" : "#fca5a5"
                  }}>
                    {smtpTestResult.success ? (
                      <div>
                        <strong>Conexiune reușită ({smtpTestResult.serviceType ? smtpTestResult.serviceType.toUpperCase() : "OK"})!</strong> {smtpTestResult.message || `Timp de răspuns: ${smtpTestResult.latencyMs} ms. Serviciul este gata de expediere.`}
                      </div>
                    ) : (
                      <div><strong>Eroare expediere:</strong> {smtpTestResult.error}</div>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleTestSmtp}
                    disabled={isTestingSmtp}
                  >
                    <Send size={14} className={isTestingSmtp ? "animate-spin" : ""} />
                    {isTestingSmtp ? "Se testează..." : `Testează Conexiunea (${(imapSettings.mail_service_type || 'smtp').toUpperCase()})`}
                  </button>

                  <button type="submit" className="btn btn-primary">
                    Salvează Toate Setările de Corespondență
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* TAB 5: EXCEPTII DE LA STERGERE */}
        {activeTab === 'exceptions' && (
          <div style={{ maxWidth: '750px', margin: '0 auto' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Excepții de la ștergere</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '24px' }}>
              Domeniile din această listă sunt <strong>protejate</strong>: când un utilizator șterge un e-mail primit de la aceste domenii,
              mesajul este eliminat doar din aplicație, <strong>NU</strong> și din căsuța poștală originală (serverul IMAP).
              Pentru orice alt domeniu, e-mailul se va șterge și din căsuța originală de pe server.
              În ambele cazuri, e-mailul șters <strong>nu va mai reapărea</strong> la apăsarea butonului de sincronizare IMAP.
            </p>

            {/* Formular Adaugare Domeniu */}
            <form onSubmit={handleAddException} style={{
              background: 'var(--bg-secondary)',
              padding: '20px',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              marginBottom: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Domeniu protejat</label>
                  <input
                    type="text"
                    required
                    value={newExceptionDomain}
                    onChange={(e) => setNewExceptionDomain(e.target.value)}
                    placeholder="exemplu: domeniu.ro sau gmail.com"
                    style={{ fontSize: '0.9rem' }}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Descriere / Notă (opțional)</label>
                  <input
                    type="text"
                    value={newExceptionDesc}
                    onChange={(e) => setNewExceptionDesc(e.target.value)}
                    placeholder="ex: Clienți strategici, parteneri, audit"
                    style={{ fontSize: '0.9rem' }}
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Plus size={15} />
                  Adaugă Domeniu în Excepții
                </button>
              </div>
            </form>

            {/* Tabel Domenii Protejate */}
            <div style={{
              background: 'var(--bg-secondary)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              overflow: 'hidden'
            }}>
              <div style={{
                padding: '14px 20px',
                borderBottom: '1px solid var(--border-color)',
                fontSize: '0.9rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: '#60a5fa'
              }}>
                <Shield size={16} />
                Domenii Protejate de la Ștergerea IMAP ({deleteExceptions.length})
              </div>

              {deleteExceptions.length === 0 ? (
                <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Nu există domenii adăugate în lista de excepții. E-mailurile șterse vor fi eliminate și din căsuța poștală originală (serverul IMAP).
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '10px 20px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Domeniu</th>
                      <th style={{ padding: '10px 20px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Descriere</th>
                      <th style={{ padding: '10px 20px', textAlign: 'left', fontWeight: 600, color: 'var(--text-secondary)' }}>Data adăugării</th>
                      <th style={{ padding: '10px 20px', textAlign: 'center', fontWeight: 600, color: 'var(--text-secondary)' }}>Acțiuni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deleteExceptions.map((exc) => (
                      <tr key={exc.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '12px 20px', fontWeight: 600 }}>
                          <span style={{
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: '#60a5fa',
                            padding: '3px 10px',
                            borderRadius: '4px',
                            fontSize: '0.85rem',
                            fontFamily: 'monospace'
                          }}>
                            @{exc.domain}
                          </span>
                        </td>
                        <td style={{ padding: '12px 20px', color: 'var(--text-secondary)' }}>
                          {exc.description || '—'}
                        </td>
                        <td style={{ padding: '12px 20px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          {exc.created_at ? new Date(exc.created_at).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        </td>
                        <td style={{ padding: '12px 20px', textAlign: 'center' }}>
                          <button
                            className="btn btn-danger"
                            style={{ padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => handleDeleteException(exc)}
                          >
                            <Trash2 size={13} />
                            Elimină
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{
              marginTop: '20px',
              padding: '14px 18px',
              background: 'rgba(250, 204, 21, 0.08)',
              border: '1px solid rgba(250, 204, 21, 0.3)',
              borderRadius: '8px',
              fontSize: '0.82rem',
              color: '#fcd34d'
            }}>
              <strong>Informație:</strong> Când un utilizator șterge un e-mail:
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                <li>Dacă adresa expeditorului aparține unui domeniu de mai sus &rarr; e-mailul este șters <strong>doar din aplicația locală</strong> și rămâne intact pe serverul IMAP.</li>
                <li>Dacă adresa expeditorului NU este protejată &rarr; e-mailul se șterge <strong>atât din aplicație cât și din căsuța originală de pe server</strong>.</li>
                <li>În oricare dintre situații, e-mailul <strong>nu va mai fi reimportat</strong> la o viitoare sincronizare.</li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB 4: SECURITATE PAROLA ADMIN */}
        {activeTab === 'security' && (
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Schimbare Parolă de Administrare</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '24px' }}>
              Aceasta este parola separată folosită exclusiv pentru accesul în acest Panou de Administrare.
            </p>

            <form onSubmit={handleChangeAdminPassword} style={{ background: 'var(--bg-secondary)', padding: '24px', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label">Parola Actuală de Administrare</label>
                <input
                  type="password"
                  required
                  value={currentAdminPass}
                  onChange={(e) => setCurrentAdminPass(e.target.value)}
                  placeholder="Introduceți parola curentă..."
                />
              </div>

              <div className="form-group">
                <label className="form-label">Noua Parolă de Administrare</label>
                <input
                  type="password"
                  required
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder="Minim 4 caractere..."
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button type="submit" className="btn btn-admin">
                  <Key size={15} />
                  Actualizează Parola de Administrare
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 6: SEMNATURA GLOBALA COMPANIE & PE NIVELE IERARHICE */}
        {activeTab === 'signature' && (() => {
          const selectedNode = selectedSigNodeId === 'global'
            ? null
            : flatHierarchy.find(n => String(n.id) === String(selectedSigNodeId));

          const getInheritedInfo = (node) => {
            if (!node) return null;
            let parentId = node.parent_id;
            const visited = new Set([node.id]);
            while (parentId && !visited.has(parentId)) {
              visited.add(parentId);
              const pNode = flatHierarchy.find(n => n.id === parentId);
              if (!pNode) break;
              const pSig = hierarchySignatures[pNode.id];
              if (pSig && pSig.trim() !== '') {
                return { label: `${pNode.name} (Nv.${pNode.level_depth})`, template: pSig };
              }
              parentId = pNode.parent_id;
            }
            if (globalSignature && globalSignature.trim() !== '') {
              return { label: 'Semnătura Globală Implicită', template: globalSignature };
            }
            return { label: 'Nicio semnătură configurată', template: '' };
          };

          const renderSigTreeList = (nodes, depth = 1) => {
            if (!nodes || nodes.length === 0) return null;
            return nodes.map(node => {
              const isSelected = String(selectedSigNodeId) === String(node.id);
              const hasCustomSig = Boolean(hierarchySignatures[node.id] && hierarchySignatures[node.id].trim() !== '');
              return (
                <React.Fragment key={node.id}>
                  <div
                    onClick={() => setSelectedSigNodeId(String(node.id))}
                    style={{
                      padding: '8px 10px',
                      paddingLeft: `${10 + (depth - 1) * 14}px`,
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      fontSize: '0.82rem',
                      background: isSelected ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                      border: `1px solid ${isSelected ? '#3b82f6' : 'transparent'}`,
                      marginBottom: '4px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                      <span
                        className="level-badge"
                        style={{
                          backgroundColor: `${node.color || '#3b82f6'}25`,
                          color: node.color || '#93c5fd',
                          border: `1px solid ${node.color || '#3b82f6'}50`,
                          flexShrink: 0
                        }}
                      >
                        Nv.{node.level_depth}
                      </span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: isSelected ? 600 : 400 }}>
                        {node.name}
                      </span>
                    </div>
                    {hasCustomSig && (
                      <span
                        title="Are model propriu de semnătură"
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: '#10b981',
                          flexShrink: 0
                        }}
                      />
                    )}
                  </div>
                  {node.children && node.children.length > 0 && renderSigTreeList(node.children, depth + 1)}
                </React.Fragment>
              );
            });
          };

          const currentText = selectedSigNodeId === 'global'
            ? globalSignature
            : (hierarchySignatures[selectedSigNodeId] || '');

          const inherited = selectedNode ? getInheritedInfo(selectedNode) : null;

          return (
            <div style={{ maxWidth: '1050px', margin: '0 auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', marginBottom: '20px', flexWrap: 'wrap' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Modele Semnătură E-mail (Global &amp; per Nivel Ierarhic)</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    Puteți configura o semnătură globală implicită și câte un model propriu pentru fiecare nivel ierarhic. Dacă un nivel nu are model propriu, moștenește automat modelul nivelului părinte sau semnătura globală.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveAllSignatures}
                  disabled={isSavingSig}
                >
                  <Check size={15} />
                  {isSavingSig ? 'Se salvează...' : 'Salvează Toate Modelele'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 320px) 1fr', gap: '20px', alignItems: 'start' }}>
                {/* Coloana stanga: selector Global + Arbore Nivele */}
                <div style={{ background: 'var(--bg-secondary)', padding: '14px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Implicit (Toată compania)
                  </div>
                  <div
                    onClick={() => setSelectedSigNodeId('global')}
                    style={{
                      padding: '9px 10px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.85rem',
                      fontWeight: selectedSigNodeId === 'global' ? 600 : 500,
                      background: selectedSigNodeId === 'global' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${selectedSigNodeId === 'global' ? '#3b82f6' : 'var(--border-color)'}`,
                      marginBottom: '14px'
                    }}
                  >
                    <span>Semnătură Globală Implicită</span>
                    {globalSignature && globalSignature.trim() !== '' && (
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
                    )}
                  </div>

                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Nivele Ierarhice</span>
                    <span style={{ color: '#10b981', fontWeight: 500, textTransform: 'none' }}>● configurată</span>
                  </div>

                  <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
                    {hierarchyTree && hierarchyTree.length > 0 ? (
                      renderSigTreeList(hierarchyTree, 1)
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '10px' }}>
                        Nu există nivele ierarhice definite.
                      </div>
                    )}
                  </div>
                </div>

                {/* Coloana dreapta: Editor model selectat */}
                <form onSubmit={handleSaveCurrentScopeSignature} style={{ background: 'var(--bg-secondary)', padding: '24px', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Editare model semnătură pentru:</div>
                      <h4 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '2px 0 0 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {selectedNode ? (
                          <>
                            <span
                              className="level-badge"
                              style={{
                                backgroundColor: `${selectedNode.color || '#3b82f6'}25`,
                                color: selectedNode.color || '#93c5fd',
                                border: `1px solid ${selectedNode.color || '#3b82f6'}50`
                              }}
                            >
                              Nv.{selectedNode.level_depth}
                            </span>
                            <span>{selectedNode.name}</span>
                          </>
                        ) : (
                          <span>Semnătură Globală Implicită</span>
                        )}
                      </h4>
                    </div>

                    {selectedNode && currentText.trim() !== '' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleResetNodeSignature(selectedNode.id)}
                        title="Șterge modelul propriu al acestui nivel și revino la moștenirea părinte/globală"
                      >
                        <Trash2 size={13} />
                        Revino la implicit
                      </button>
                    )}
                  </div>

                  {selectedNode && currentText.trim() === '' && inherited && (
                    <div style={{ background: 'rgba(245, 158, 11, 0.08)', padding: '10px 14px', borderRadius: '6px', fontSize: '0.8rem', color: '#fcd34d', border: '1px solid rgba(245, 158, 11, 0.25)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <span>
                        Acest nivel nu are momentan o semnătură proprie. Se va folosi automat: <strong>{inherited.label}</strong>.
                      </span>
                      {inherited.template && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setHierarchySignatures(prev => ({ ...prev, [selectedNode.id]: inherited.template }))}
                        >
                          Copiază modelul moștenit
                        </button>
                      )}
                    </div>
                  )}

                  <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '12px 16px', borderRadius: '6px', fontSize: '0.8rem', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <strong>Variabile dinamice per utilizator (editabile doar de Admin):</strong>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const tmpl = `Cu deosebită stimă,\n{nume} {prenume}\n{job_title} | {hierarchy}\nTel: {telefon}\nE-mail: {mail}`;
                          if (selectedSigNodeId === 'global') setGlobalSignature(tmpl);
                          else setHierarchySignatures(prev => ({ ...prev, [selectedSigNodeId]: tmpl }));
                        }}
                      >
                        Inserează model complet
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', marginTop: '6px' }}>
                      <div><code>{'{nume}'}</code> &mdash; Nume (familie)</div>
                      <div><code>{'{prenume}'}</code> &mdash; Prenume</div>
                      <div><code>{'{mail}'}</code> &mdash; Mail semnătură</div>
                      <div><code>{'{telefon}'}</code> &mdash; Telefon utilizator</div>
                      <div><code>{'{name}'}</code> &mdash; Nume afișat complet</div>
                      <div><code>{'{job_title}'}</code> &mdash; Funcția utilizatorului</div>
                      <div><code>{'{hierarchy}'}</code> &mdash; Denumirea nivelului</div>
                      <div><code>{'{email}'}</code> &mdash; E-mail cont</div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Șablon Semnătură</label>
                    <textarea
                      rows={7}
                      value={currentText}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (selectedSigNodeId === 'global') {
                          setGlobalSignature(val);
                        } else {
                          setHierarchySignatures(prev => ({ ...prev, [selectedSigNodeId]: val }));
                        }
                      }}
                      placeholder={`Cu deosebită stimă,\n{name}\n{job_title} | {hierarchy}\nE-mail: {email}\nCompania Noastră SRL | Tel: +40 21 000 0000`}
                      style={{ fontFamily: 'monospace', fontSize: '0.85rem', padding: '12px' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                    <button type="submit" className="btn btn-primary" disabled={isSavingSig}>
                      {isSavingSig ? 'Se salvează...' : (selectedNode ? `Salvează Semnătura (${selectedNode.name})` : 'Salvează Semnătura Globală')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}
      </div>

      {/* MODAL ADAUGARE / EDITARE UTILIZATOR & POZITIE IERARHICA */}
      {userModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '560px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserPlus size={20} style={{ color: '#818cf8' }} />
                <h3>{editingUser ? 'Editează Utilizator & Poziție Ierarhică' : 'Adaugă Utilizator Nou în Ierarhie'}</h3>
              </div>
              <button onClick={() => setUserModalOpen(false)} style={{ background: 'transparent', color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveUser}>
              <div className="modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="form-group">
                    <label className="form-label">Nume Afișat (Complet)</label>
                    <input
                      type="text"
                      required
                      autoFocus
                      value={userFormDisplayName}
                      onChange={(e) => setUserFormDisplayName(e.target.value)}
                      placeholder="ex: Ion Popescu"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Nume Utilizator (Username)</label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingUser)}
                      value={userFormUsername}
                      onChange={(e) => setUserFormUsername(e.target.value)}
                      placeholder="ex: ipopescu"
                    />
                  </div>
                </div>

                {/* Date personale pentru Semnatura - Editabile DOAR de Admin */}
                <div style={{ background: 'rgba(16, 185, 129, 0.06)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#86efac', marginBottom: '8px' }}>
                    Date individuale pentru Semnătură (editabile exclusiv din Administrare):
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Nume (Familie)</label>
                      <input
                        type="text"
                        value={userFormLastName}
                        onChange={(e) => setUserFormLastName(e.target.value)}
                        placeholder="ex: Popescu"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Prenume</label>
                      <input
                        type="text"
                        value={userFormFirstName}
                        onChange={(e) => setUserFormFirstName(e.target.value)}
                        placeholder="ex: Ion"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Mail (pt. Semnătură)</label>
                      <input
                        type="email"
                        value={userFormSignatureEmail}
                        onChange={(e) => setUserFormSignatureEmail(e.target.value)}
                        placeholder="ion.popescu@pbasig.ro"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.75rem' }}>Telefon</label>
                      <input
                        type="text"
                        value={userFormPhone}
                        onChange={(e) => setUserFormPhone(e.target.value)}
                        placeholder="07xx xxx xxx"
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '14px' }}>
                  <div className="form-group">
                    <label className="form-label">Funcție / Titlu Poziție</label>
                    <input
                      type="text"
                      value={userFormJobTitle}
                      onChange={(e) => setUserFormJobTitle(e.target.value)}
                      placeholder="ex: Director Vânzări, Specialist IT"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Rol în Aplicație</label>
                    <select
                      value={userFormRole}
                      onChange={(e) => setUserFormRole(e.target.value)}
                    >
                      <option value="user">Utilizator Standard</option>
                      <option value="operator">Operator</option>
                      <option value="manager">Manager</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                </div>

                {/* SELECTOR POZITIE IERARHICA */}
                <div className="form-group" style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                  <label className="form-label" style={{ color: '#93c5fd', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers size={14} />
                    Poziție în Structura Ierarhică (Pe oricâte nivele):
                  </label>
                  <select
                    value={userFormHierarchyId}
                    onChange={(e) => setUserFormHierarchyId(e.target.value)}
                    style={{ width: '100%', fontSize: '0.875rem', fontWeight: 500 }}
                  >
                    <option value="">-- Fără poziție ierarhică (Neasignat) --</option>
                    {flatHierarchy.map(node => (
                      <option key={node.id} value={node.id}>
                        {'  '.repeat(node.level_depth - 1)}[Nivel {node.level_depth}] {node.name} {node.code ? `(${node.code})` : ''}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Selectați nivelul din structură căruia îi aparține acest utilizator.
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div className="form-group">
                    <label className="form-label">Adresă E-mail Notificări</label>
                    <input
                      type="email"
                      value={userFormEmail}
                      onChange={(e) => setUserFormEmail(e.target.value)}
                      placeholder="nume@companie.ro"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">{editingUser ? 'Parolă aplicație (opțional)' : 'Parolă conectare aplicație'}</label>
                    <input
                      type="password"
                      required={!editingUser}
                      value={userFormPassword}
                      onChange={(e) => setUserFormPassword(e.target.value)}
                      placeholder={editingUser ? 'Lăsați gol dacă nu schimbați' : 'Introduceți parola...'}
                    />
                  </div>
                </div>

                {/* SECTIUNE CREDENTIALE IMAP DEDICATE */}
                <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                  <label className="form-label" style={{ color: '#6ee7b7', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                    📬 Căsuță Poștală IMAP Dedicată (Opțional):
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '10px' }}>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.725rem' }}>Utilizator IMAP / Căsuță E-mail</label>
                      <input
                        type="text"
                        value={userFormImapUser}
                        onChange={(e) => setUserFormImapUser(e.target.value)}
                        placeholder="ex: ion.popescu@pbasig.ro"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.725rem' }}>Parolă IMAP E-mail</label>
                      <input
                        type="password"
                        value={userFormImapPass}
                        onChange={(e) => setUserFormImapPass(e.target.value)}
                        placeholder={editingUser && editingUser.has_imap_pass ? '••••••••' : 'Parolă IMAP...'}
                      />
                    </div>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                    Dacă este completat, acest utilizator se va conecta și își va sincroniza propria căsuță IMAP. Dacă se lasă gol, va folosi căsuța globală a companiei.
                  </span>

                  {/* PROPRIUL SERVER OUTGOING (SMTP) AL UTILIZATORULUI */}
                  <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px dashed rgba(255,255,255,0.1)" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#60a5fa", display: "block", marginBottom: "8px" }}>
                      📤 Outgoing (SMTP) Personalizat Utilizator:
                    </span>
                    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "10px", marginBottom: "8px" }}>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: "0.7rem" }}>Server SMTP (Opțional)</label>
                        <input
                          type="text"
                          value={userFormSmtpHost}
                          onChange={(e) => setUserFormSmtpHost(e.target.value)}
                          placeholder="ex: mail.pbasig.ro"
                          style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: "0.7rem" }}>Port SMTP</label>
                        <input
                          type="number"
                          value={userFormSmtpPort}
                          onChange={(e) => setUserFormSmtpPort(e.target.value)}
                          placeholder="465"
                          style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                        />
                      </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: "0.7rem" }}>Utilizator SMTP Expeditor</label>
                        <input
                          type="text"
                          value={userFormSmtpUser}
                          onChange={(e) => setUserFormSmtpUser(e.target.value)}
                          placeholder="Lăsați gol pt. a folosi IMAP"
                          style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" style={{ fontSize: "0.7rem" }}>Parolă SMTP</label>
                        <input
                          type="password"
                          value={userFormSmtpPass}
                          onChange={(e) => setUserFormSmtpPass(e.target.value)}
                          placeholder={editingUser && editingUser.has_smtp_pass ? '•••••••• (Lăsați gol pt. păstrare)' : 'Parolă trimitere (sau IMAP)...'}
                          style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                        />
                      </div>
                    </div>
                    <span style={{ fontSize: "0.685rem", color: "var(--text-muted)", display: "block", marginTop: "4px" }}>
                      Dacă lăsați gol, utilizatorul va expedia e-mailurile și link-urile securizate folosind credențialele căsuței sale IMAP sau serverul implicit.
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setUserModalOpen(false)}>
                  Anulează
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingUser ? 'Salvează Modificările' : 'Creează Utilizatorul'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADAUGARE / EDITARE NIVEL IERARHIC */}
      {nodeModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>{editingNode ? 'Editează Denumire Nivel' : (parentIdForNew ? '+ Adaugă Subnivel Ierarhic' : '+ Adaugă Nivel Rădăcină (Nivel 1)')}</h3>
              <button onClick={() => setNodeModalOpen(false)} style={{ background: 'transparent', color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveNode}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Denumire Nivel (Editabilă)</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={nodeName}
                    onChange={(e) => setNodeName(e.target.value)}
                    placeholder="ex: Departament Vânzări, Divizia Sud, etc."
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Cod / Prescurtare</label>
                    <input
                      type="text"
                      value={nodeCode}
                      onChange={(e) => setNodeCode(e.target.value)}
                      placeholder="ex: VNZ-01"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Culoare Etichetă</label>
                    <input
                      type="color"
                      style={{ height: '40px', padding: '2px', cursor: 'pointer' }}
                      value={nodeColor}
                      onChange={(e) => setNodeColor(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Descriere Nivel</label>
                  <textarea
                    rows={3}
                    value={nodeDesc}
                    onChange={(e) => setNodeDesc(e.target.value)}
                    placeholder="Descrierea atribuțiilor sau specificul acestui nivel..."
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setNodeModalOpen(false)}>
                  Anulează
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingNode ? 'Salvează Modificările' : 'Creează Nivelul'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONFIGURARE GOOGLE AUTHENTICATOR 2FA */}
      {twoFaModalOpen && twoFaData && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Smartphone size={20} style={{ color: '#60a5fa' }} />
                <h3>Configurare Google Authenticator</h3>
              </div>
              <button onClick={() => setTwoFaModalOpen(false)} style={{ background: 'transparent', color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                Scanați codul QR cu aplicația <strong>Google Authenticator</strong> de pe telefon pentru utilizatorul <strong>{selectedUser2FA?.username}</strong>:
              </p>

              {/* Imagine Cod QR generat */}
              <div style={{ background: 'white', padding: '12px', borderRadius: '8px', display: 'inline-block', margin: '0 auto 12px' }}>
                <img src={twoFaData.qrCode} alt="Cod QR Google Authenticator" style={{ width: '200px', height: '200px', display: 'block' }} />
              </div>

              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Cheie manuală de configurare:<br />
                <code style={{ fontSize: '0.85rem', color: '#93c5fd', background: 'rgba(15, 23, 42, 0.6)', padding: '3px 8px', borderRadius: '4px', wordBreak: 'break-all' }}>
                  {twoFaData.secret}
                </code>
              </div>

              {/* Testare Cod 6 Cifre */}
              <div style={{ background: 'rgba(15, 23, 42, 0.4)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                  Testare cod 6 cifre (cu telefonul sau direct din browser):
                </label>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="000000"
                    value={verifyTestCode}
                    onChange={(e) => setVerifyTestCode(e.target.value.replace(/[^0-9]/g, ''))}
                    style={{ width: '130px', textAlign: 'center', fontSize: '1.2rem', letterSpacing: '0.2em' }}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleTest2FACode}>
                    Verifică
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title="Generează codul acum direct din calculator fără telefon"
                    onClick={async () => {
                      try {
                        const res = await fetch(`/api/admin/users/${selectedUser2FA.id}/current-token`, { credentials: 'include' });
                        const d = await res.json();
                        if (d.token) {
                          setVerifyTestCode(d.token);
                          setVerifyStatus({ ok: true, msg: `Cod generat din browser: ${d.token} (expiră în ${d.remainingSeconds}s)` });
                        }
                      } catch (err) {
                        console.error(err);
                      }
                    }}
                    style={{ background: 'rgba(99, 102, 241, 0.25)', color: '#c7d2fe' }}
                  >
                    Generează din Browser
                  </button>
                </div>

                {verifyStatus && (
                  <div style={{ marginTop: '8px', fontSize: '0.75rem', color: verifyStatus.ok ? '#34d399' : '#f87171' }}>
                    {verifyStatus.msg}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  handleToggle2FA(selectedUser2FA.id, true);
                  setTwoFaModalOpen(false);
                }}
              >
                Activează 2FA pentru Utilizator
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
