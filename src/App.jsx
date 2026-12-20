import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar.jsx';
import HierarchySidebar from './components/HierarchySidebar.jsx';
import MailView from './components/MailView.jsx';
import AdminPanel from './components/AdminPanel.jsx';
import LoginModal from './components/LoginModal.jsx';
import AdminLoginModal from './components/AdminLoginModal.jsx';
import ComposeModal from './components/ComposeModal.jsx';
import UserMailSettingsModal from './components/UserMailSettingsModal.jsx';
import ContactsModal from './components/ContactsModal.jsx';
import FolderRulesModal from './components/FolderRulesModal.jsx';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activeView, setActiveView] = useState('mail'); // 'mail' | 'admin'

  // Modale
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [adminLoginModalOpen, setAdminLoginModalOpen] = useState(false);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeInitialData, setComposeInitialData] = useState(null);
  const [isUserSettingsOpen, setIsUserSettingsOpen] = useState(false);
  const [isContactsOpen, setIsContactsOpen] = useState(false);
  const [isFolderRulesOpen, setIsFolderRulesOpen] = useState(false);
  const [folderRulesInitialFolder, setFolderRulesInitialFolder] = useState('');

  // Tema Luminoasa / Intunecata
  const [theme, setTheme] = useState(() => localStorage.getItem('app_theme') || 'dark');

  // Date E-mail & Ierarhie & Dosare
  const [emails, setEmails] = useState([]);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [selectedHierarchyId, setSelectedHierarchyId] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('');
  const [userFolders, setUserFolders] = useState([]);
  const [folderCounts, setFolderCounts] = useState({});
  const [folderRules, setFolderRules] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [hierarchyTree, setHierarchyTree] = useState([]);
  const [flatHierarchy, setFlatHierarchy] = useState([]);
  const [totalEmailsCount, setTotalEmailsCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isThreaded, setIsThreaded] = useState(false);

  // Toast Notificari
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('app_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Verificare sesiune utilizator si admin la pornire
  useEffect(() => {
    checkCurrentUser();
    checkAdminSession();
    loadHierarchy();
    loadEmails();
    loadUserFolders();
  }, []);

  // Reincarcare e-mailuri la schimbarea filtrelor
  useEffect(() => {
    loadEmails();
  }, [selectedHierarchyId, selectedFolder, searchTerm, isThreaded]);

  const checkCurrentUser = async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.user) {
        setCurrentUser(data.user);
        loadUserFolders();
      }
      loadEmails();
    } catch (err) {
      console.error(err);
    }
  };

  const checkAdminSession = async () => {
    try {
      const res = await fetch('/api/admin/check', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setIsAdmin(Boolean(data.isAdmin));
    } catch (err) {
      console.error(err);
    }
  };

  const loadHierarchy = async () => {
    try {
      const res = await fetch('/api/hierarchy', { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      if (res.ok) {
        setHierarchyTree(data.tree || []);
        setFlatHierarchy(data.flat || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSelectEmail = async (email) => {
    if (!email) {
      setSelectedEmail(null);
      return;
    }
    // Previzualizare rapida din lista
    setSelectedEmail(email);
    // Marcare rapida ca citit in starea locala a listei
    setEmails(prev => prev.map(e => e.id === email.id ? { ...e, is_read: 1 } : e));

    try {
      const res = await fetch(`/api/emails/${email.id}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data.email) {
          setSelectedEmail(data.email);
        }
      }
    } catch (err) {
      console.error('Eroare la preluarea corpului e-mailului:', err);
    }
  };

  const loadUserFolders = async () => {
    try {
      const res = await fetch('/api/user/folders', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setUserFolders(data.folders || []);
        setFolderCounts(data.counts || {});
        setFolderRules(data.rules || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateFolder = async (folderName, color = '#3b82f6') => {
    try {
      const res = await fetch('/api/user/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: folderName, color })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la crearea dosarului');
      showToast(`Dosarul "${folderName}" a fost creat!`, 'success');
      loadUserFolders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleMoveEmailToFolder = async (emailId, folderName) => {
    try {
      const res = await fetch(`/api/emails/${emailId}/folder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ folder: folderName })
      });
      if (!res.ok) throw new Error('Eroare la mutarea e-mailului');
      const labelMap = { INBOX: 'Primite', SENT: 'Mesaje Trimise', DRAFTS: 'Ciorne', TRASH: 'Mesaje Șterse' };
      showToast(`E-mailul a fost mutat în dosarul "${labelMap[folderName] || folderName}".`, 'success');
      loadEmails();
      loadUserFolders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRestoreEmail = async (emailId) => {
    try {
      const res = await fetch(`/api/emails/${emailId}/restore`, {
        method: 'PUT',
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la restaurare');
      showToast(`E-mailul a fost restaurat în "${data.restored_folder}".`, 'success');
      loadEmails();
      loadUserFolders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddContactFromSender = async (name, email) => {
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: name || email, email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la adăugarea în agendă');
      if (data.alreadyExists) {
        showToast(`"${email}" este deja salvat în Address Book.`, 'info');
      } else {
        showToast(`"${name || email}" a fost adăugat în Address Book!`, 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const res = await fetch('/api/emails/empty-trash', {
        method: 'POST',
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Eroare la golirea coșului');
      showToast(`Au fost șterse definitiv ${data.deletedCount} mesaje.`, 'info');
      setSelectedEmail(null);
      loadEmails();
      loadUserFolders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteFolder = async (folder) => {
    if (!window.confirm(`Sigur doriți să ștergeți dosarul "${folder.name}"?`)) return;
    try {
      const res = await fetch(`/api/user/folders/${folder.id}`, { method: 'DELETE', credentials: 'include' });
      if (res.ok) {
        showToast('Dosarul a fost șters.', 'info');
        if (selectedFolder === folder.name) setSelectedFolder('');
        loadUserFolders();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleClaim = async (email) => {
    const isCurrentlyClaimedByMe = email.claimed_by_user_id === (currentUser && currentUser.id);
    try {
      const res = await fetch(`/api/emails/${email.id}/claim`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ release: isCurrentlyClaimedByMe })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(
          isCurrentlyClaimedByMe ? 'Ați eliberat e-mailul din preluare.' : 'Ați preluat acest e-mail în rezolvare!',
          'success'
        );
        setEmails(prev => prev.map(e => e.id === email.id ? { 
          ...e, 
          claimed_by_user_id: data.claimed_by_user_id,
          claimed_by_name: data.claimed_by_name
        } : e));
        if (selectedEmail?.id === email.id) {
          setSelectedEmail(prev => ({
            ...prev,
            claimed_by_user_id: data.claimed_by_user_id,
            claimed_by_name: data.claimed_by_name
          }));
        }
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const loadEmails = async () => {
    try {
      let url = '/api/emails?';
      if (selectedFolder) {
        url += `folder=${encodeURIComponent(selectedFolder)}`;
      } else if (selectedHierarchyId === 'flagged') {
        url += 'flagged=1';
      } else if (selectedHierarchyId) {
        url += `hierarchy_id=${encodeURIComponent(selectedHierarchyId)}`;
      }
      if (searchTerm) {
        url += `&search=${encodeURIComponent(searchTerm)}`;
      }

      const res = await fetch(url, { credentials: 'include' });
      const data = await res.json();
      if (res.ok) {
        let loadedEmails = data.emails || [];

        // Daca este activ modul Threaded, grupam dupa subiect
        if (isThreaded) {
          const map = new Map();
          loadedEmails.forEach(em => {
            const cleanSubj = (em.subject || '').replace(/^(Re|Fwd):\s*/i, '').trim().toLowerCase();
            if (!map.has(cleanSubj)) {
              map.set(cleanSubj, em);
            }
          });
          loadedEmails = Array.from(map.values());
        }

        setEmails(loadedEmails);
        if (selectedHierarchyId === '' && !selectedFolder && !searchTerm) {
          setTotalEmailsCount(loadedEmails.length);
        }
        if (loadedEmails.length > 0) {
          if (!selectedEmail || !loadedEmails.some(e => e.id === selectedEmail.id)) {
            handleSelectEmail(loadedEmails[0]);
          }
        } else {
          setSelectedEmail(null);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSyncImap = async () => {
    setIsSyncing(true);
    showToast('Sincronizare IMAP în desfășurare...', 'info');
    try {
      const res = await fetch('/api/imap/sync', { method: 'POST', credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Sincronizare completă: ${data.count} e-mailuri noi descărcate.`, 'success');
        setSelectedEmail(null);
        await loadEmails();
        loadHierarchy();
        loadUserFolders();
      } else {
        showToast(data.error || 'Serverul IMAP nu a putut fi contactat.', 'error');
      }
    } catch (err) {
      showToast('Eroare la sincronizare IMAP: ' + err.message, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOpenAdmin = () => {
    if (isAdmin) {
      setActiveView('admin');
    } else {
      setAdminLoginModalOpen(true);
    }
  };

  const handleAdminLoginSuccess = () => {
    setIsAdmin(true);
    setActiveView('admin');
    showToast('Autentificat în Panoul de Administrare cu succes!', 'success');
  };

  const handleUserLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    setCurrentUser(null);
    setEmails([]);
    setSelectedEmail(null);
    showToast('V-ați deconectat de la cont.', 'info');
  };

  const handleAssignHierarchy = async (emailId, hierarchyId) => {
    try {
      const res = await fetch(`/api/emails/${emailId}/hierarchy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ hierarchy_id: hierarchyId })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`E-mailul a fost asociat la: ${data.hierarchy_name}`, 'success');
        loadEmails();
        loadHierarchy();
        if (selectedEmail && selectedEmail.id === emailId) {
          setSelectedEmail(prev => ({
            ...prev,
            hierarchy_id: data.hierarchy_id,
            hierarchy_name: data.hierarchy_name
          }));
        }
      }
    } catch (err) {
      showToast('Eroare la asignare: ' + err.message, 'error');
    }
  };

  
  const handleDeleteEmail = async (emailId) => {
    try {
      const res = await fetch(`/api/emails/${emailId}`, { method: "DELETE", credentials: 'include' });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.moved_to_trash) {
          showToast("E-mailul a fost mutat în Mesaje Șterse.", "info");
        } else if (data.is_protected_domain) {
          showToast("E-mailul a fost șters din aplicație (domeniu protejat, păstrat pe serverul IMAP).", "info");
        } else if (data.deleted_from_imap) {
          showToast("E-mailul a fost șters definitiv din aplicație și din căsuța originală de mail.", "info");
        } else {
          showToast("E-mailul a fost șters definitiv.", "info");
        }
        setEmails(prev => prev.filter(e => e.id !== emailId));
        if (selectedEmail?.id === emailId) {
          const remaining = emails.filter(e => e.id !== emailId);
          setSelectedEmail(remaining.length > 0 ? remaining[0] : null);
        }
        loadUserFolders();
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Eroare la ștergere: ' + res.status, 'error');
      }
    } catch (err) {
      showToast("Eroare la ștergerea e-mailului: " + err.message, "error");
    }
  };

  const handleToggleRead = async (email) => {
    const newRead = !email.is_read;
    try {
      await fetch(`/api/emails/${email.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: 'include',
        body: JSON.stringify({ is_read: newRead ? 1 : 0 })
      });
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, is_read: newRead ? 1 : 0 } : e));
      if (selectedEmail?.id === email.id) {
        setSelectedEmail(prev => ({ ...prev, is_read: newRead ? 1 : 0 }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenComposeWithData = (data = null) => {
    setComposeInitialData(data);
    setIsComposeOpen(true);
  };

  const handleToggleStar = async (email) => {
    const newFlag = !email.is_flagged;
    try {
      await fetch(`/api/emails/${email.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ is_flagged: newFlag })
      });
      setEmails(prev => prev.map(e => e.id === email.id ? { ...e, is_flagged: newFlag ? 1 : 0 } : e));
      if (selectedEmail?.id === email.id) {
        setSelectedEmail(prev => ({ ...prev, is_flagged: newFlag ? 1 : 0 }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="app-container">
      {/* Bara de Navigare Superioara */}
      <Navbar
        user={currentUser}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={handleUserLogout}
        onOpenAdmin={handleOpenAdmin}
        isAdmin={isAdmin}
        onSyncImap={handleSyncImap}
        isSyncing={isSyncing}
        activeView={activeView}
        setActiveView={setActiveView}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenContacts={() => setIsContactsOpen(true)}
        onOpenUserSettings={() => {
          if (!currentUser) {
            setLoginModalOpen(true);
          } else {
            setIsUserSettingsOpen(true);
          }
        }}
        onOpenCompose={() => handleOpenComposeWithData(null)}
      />

      {/* Zona Principala */}
      <main className="main-content">
        {activeView === 'admin' ? (
          <AdminPanel
            hierarchyTree={hierarchyTree}
            flatHierarchy={flatHierarchy}
            onReloadHierarchy={loadHierarchy}
            onShowToast={showToast}
          />
        ) : (
          <>
            <HierarchySidebar
              hierarchyTree={hierarchyTree}
              selectedHierarchyId={selectedHierarchyId}
              onSelectHierarchy={(hId) => {
                setSelectedFolder('');
                setSelectedHierarchyId(hId);
              }}
              totalEmailsCount={totalEmailsCount}
              userFolders={userFolders}
              folderCounts={folderCounts}
              selectedFolder={selectedFolder}
              onSelectFolder={(folderName) => {
                setSelectedHierarchyId('');
                setSelectedFolder(folderName);
              }}
              onCreateFolder={handleCreateFolder}
              onDeleteFolder={handleDeleteFolder}
              onDropEmailOnNode={handleAssignHierarchy}
              onDropEmailOnFolder={handleMoveEmailToFolder}
              onOpenFolderRules={(folderName) => {
                setFolderRulesInitialFolder(folderName || '');
                setIsFolderRulesOpen(true);
              }}
            />

            <MailView
              currentUser={currentUser}
              onOpenLogin={() => setLoginModalOpen(true)}
              emails={emails}
              selectedEmail={selectedEmail}
              onSelectEmail={handleSelectEmail}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              flatHierarchy={flatHierarchy}
              userFolders={userFolders}
              selectedFolder={selectedFolder}
              onAssignHierarchy={handleAssignHierarchy}
              onMoveEmailToFolder={handleMoveEmailToFolder}
              onRestoreEmail={handleRestoreEmail}
              onEmptyTrash={handleEmptyTrash}
              onToggleStar={handleToggleStar}
              onDeleteEmail={handleDeleteEmail}
              onToggleRead={handleToggleRead}
              onOpenCompose={handleOpenComposeWithData}
              onToggleClaim={handleToggleClaim}
              onAddContactFromSender={handleAddContactFromSender}
              isThreaded={isThreaded}
              onToggleThreaded={() => setIsThreaded(prev => !prev)}
            />
          </>
        )}
      </main>

      <UserMailSettingsModal
        isOpen={isUserSettingsOpen}
        onClose={() => setIsUserSettingsOpen(false)}
        currentUser={currentUser}
        userFolders={userFolders}
        onReloadFolders={loadUserFolders}
        onReloadEmails={loadEmails}
        onSaved={(msg) => {
          showToast(msg, "success");
          checkCurrentUser();
        }}
      />

      <ContactsModal
        isOpen={isContactsOpen}
        onClose={() => setIsContactsOpen(false)}
        currentUser={currentUser}
        isAdmin={isAdmin}
        onShowToast={showToast}
        onSelectContact={(c) => {
          setIsContactsOpen(false);
          handleOpenComposeWithData({ to: `${c.name} <${c.email}>` });
        }}
      />

      <FolderRulesModal
        isOpen={isFolderRulesOpen}
        onClose={() => setIsFolderRulesOpen(false)}
        userFolders={userFolders}
        rules={folderRules}
        initialFolderName={folderRulesInitialFolder}
        onReloadFolders={loadUserFolders}
        onReloadEmails={loadEmails}
        onShowToast={showToast}
      />

      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => {
          setIsComposeOpen(false);
          setComposeInitialData(null);
        }}
        initialData={composeInitialData}
        flatHierarchy={flatHierarchy}
        currentUser={currentUser}
        onEmailSent={(msg) => {
          showToast(msg, "success");
          loadEmails();
          loadUserFolders();
        }}
      />


      {/* Modale */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          loadEmails();
          loadUserFolders();
          showToast(`Bun venit, ${user.displayName}!`, 'success');
        }}
      />

      <AdminLoginModal
        isOpen={adminLoginModalOpen}
        onClose={() => setAdminLoginModalOpen(false)}
        onLoginSuccess={handleAdminLoginSuccess}
      />

      {/* Container Notificari Toast */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}
