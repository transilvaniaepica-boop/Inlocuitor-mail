
// Global process error handlers to prevent unhandled socket timeouts from crashing the server
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Process] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { db, dbAsync } = require('./db');
const { generateSecret, getOtpAuthUrl, generateQRCodeDataUrl, verifyTOTP } = require('./totp');
const { testImapConnection, syncImap } = require('./imap');
const crypto = require("crypto");
const multer = require("multer");
const { testSmtpConnection, sendEmailWithLinks } = require("./smtp");
const {
  extractAddressesFromInput,
  harvestContactsToAddressBook,
  applyFolderRulesToExistingEmails
} = require('./mailHelpers');

const app = express();
const PORT = process.env.PORT || 3005;

app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true }));

// Configurare director uploads pentru pastrarea documentelor
const uploadsDir = path.join(process.env.DATA_DIR || path.join(require("os").homedir(), ".inlocuitor_mail_simplificat"), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const uniqueName = crypto.randomUUID() + ext;
    cb(null, uniqueName);
  }
});
const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // pana la 50MB per fisier
});


app.use(session({
  secret: process.env.SESSION_SECRET || 'inlocuitor-mail-simplificat-super-secure-key-2026',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // http
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000 // 24 ore
  }
}));

// Middlewares
function requireUser(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Trebuie să fiți autentificat ca utilizator.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.isAdmin) {
    return res.status(403).json({ error: 'Acces interzis. Necesită autentificare în panoul de administrare.' });
  }
  next();
}

// ========================================================
// 1. AUTENTIFICARE UTILIZATORI (Cu suport Google 2FA TOTP)
// ========================================================

// Pasul 1: Verificare utilizator și parolă (cu protecție anti brute-force)
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Numele de utilizator și parola sunt obligatorii.' });
    }

    const user = await dbAsync.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
    if (!user) {
      return res.status(401).json({ error: 'Credențiale incorecte.' });
    }

    // Verificare blocare cont (Anti Brute-Force)
    if (user.locked_until) {
      const lockTime = new Date(user.locked_until).getTime();
      const now = Date.now();
      if (lockTime > now) {
        const remainingMinutes = Math.ceil((lockTime - now) / (60 * 1000));
        return res.status(429).json({
          error: `Contul este temporar blocat din motive de securitate (prea multe încercări eșuate). Vă rugăm să reîncercați peste ${remainingMinutes} minut(e).`
        });
      }
    }

    const passMatch = bcrypt.compareSync(password, user.password_hash);
    if (!passMatch) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      let lockQuery = 'UPDATE users SET failed_login_attempts = ? WHERE id = ?';
      let lockParams = [attempts, user.id];

      if (attempts >= 5) {
        // Blocare timp de 15 minute
        const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        lockQuery = 'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?';
        lockParams = [attempts, lockUntil, user.id];
        await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
          'WARN',
          `Contul "${user.username}" a fost blocat automat timp de 15 minute (5 încercări eșuate consecutive).`,
          'SECURITY_BRUTEFORCE'
        ]);
      }
      await dbAsync.run(lockQuery, lockParams);

      if (attempts >= 5) {
        return res.status(429).json({
          error: 'Contul dvs. a fost blocat pentru 15 minute ca măsură de protecție împotriva atacurilor.'
        });
      }

      return res.status(401).json({
        error: `Credențiale incorecte. Mai aveți ${5 - attempts} încercări înainte de blocarea temporară.`
      });
    }

    // Resetare contor incercari esuate la autentificare corecta
    await dbAsync.run('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?', [user.id]);

    // Dacă utilizatorul are 2FA activat prin Google
    if (user.two_factor_enabled && user.two_factor_secret) {
      req.session.pendingUserId = user.id;
      return res.json({
        requires2FA: true,
        message: 'Introduceți codul de 6 cifre generat de Google Authenticator de pe telefonul dumneavoastră.'
      });
    }

    // Fără 2FA: autentificare directă
    req.session.userId = user.id;
    await dbAsync.run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        phone: user.phone || '',
        signatureEmail: user.signature_email || '',
        email: user.email,
        role: user.role,
        jobTitle: user.job_title,
        hierarchyId: user.hierarchy_id,
        twoFactorEnabled: Boolean(user.two_factor_enabled)
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Eroare la autentificare: ' + err.message });
  }
});

// Pasul 2: Verificare cod 2FA din Google Authenticator
app.post('/api/auth/verify-2fa', async (req, res) => {
  try {
    const { token } = req.body;
    const userId = req.session.pendingUserId;

    if (!userId) {
      return res.status(400).json({ error: 'Sesiunea de autentificare a expirat. Reluați pasul 1.' });
    }

    const checkToken = token ? token.toString().replace(/\D/g, '') : '';
    if (checkToken.length !== 6) {
      return res.status(400).json({ error: 'Codul de verificare trebuie să conțină exact 6 cifre.' });
    }

    const user = await dbAsync.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user || !user.two_factor_secret) {
      return res.status(400).json({ error: 'Configurația 2FA a utilizatorului nu este validă.' });
    }

    const cleanToken = token ? token.toString().replace(/\D/g, "") : "";
    const isValid = verifyTOTP(cleanToken, user.two_factor_secret, 4);
    console.log();
    if (!isValid) {
      return res.status(401).json({ error: 'Codul din Google Authenticator este incorect sau a expirat.' });
    }

    // Validare cu succes
    delete req.session.pendingUserId;
    req.session.userId = user.id;
    await dbAsync.run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        phone: user.phone || '',
        signatureEmail: user.signature_email || '',
        email: user.email,
        role: user.role,
        jobTitle: user.job_title,
        hierarchyId: user.hierarchy_id,
        twoFactorEnabled: true
      }
    });
  } catch (err) {
    console.error('2FA error:', err);
    res.status(500).json({ error: 'Eroare la verificarea 2FA: ' + err.message });
  }
});

// Resetare parola cu Google 2FA (pentru orice utilizator cu 2FA configurat)
app.post('/api/auth/reset-password-2fa', async (req, res) => {
  try {
    const { username, token, newPassword } = req.body;
    if (!username || !token || !newPassword) {
      return res.status(400).json({ error: 'Numele de utilizator, codul 2FA și noua parolă sunt obligatorii.' });
    }
    if (newPassword.length < 4) {
      return res.status(400).json({ error: 'Noua parolă trebuie să aibă minim 4 caractere.' });
    }

    const user = await dbAsync.get('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
    if (!user) {
      return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });
    }
    if (!user.two_factor_enabled || !user.two_factor_secret) {
      return res.status(400).json({ error: 'Acest cont nu are activat Google 2FA. Activați 2FA din setări sau contactați administratorul.' });
    }

    const cleanToken = token.toString().replace(/\D/g, '');
    if (cleanToken.length !== 6) {
      return res.status(400).json({ error: 'Codul 2FA trebuie să conțină exact 6 cifre.' });
    }

    const isValid = verifyTOTP(cleanToken, user.two_factor_secret, 4);
    if (!isValid) {
      return res.status(401).json({ error: 'Codul 2FA din Google Authenticator este incorect sau a expirat.' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    await dbAsync.run(
      'UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
      [newHash, user.id]
    );

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Utilizatorul "${user.username}" și-a resetat parola folosind verificarea 2FA.`,
      'PASSWORD_RESET_2FA'
    ]);

    res.json({ success: true, message: 'Parola a fost resetată cu succes! Vă puteți autentifica acum cu noua parolă.' });
  } catch (err) {
    res.status(500).json({ error: 'Eroare la resetarea parolei: ' + err.message });
  }
});

// Informatii utilizator curent

// Generator cod 2FA direct in browser (fara telefon, pentru testare si utilizare din browser)
app.get('/api/auth/current-2fa-token', async (req, res) => {
  try {
    const userId = req.session.pendingUserId || req.session.userId;
    if (!userId) {
      return res.status(400).json({ error: 'Nicio sesiune de autentificare activă.' });
    }

    const user = await dbAsync.get('SELECT username, two_factor_secret FROM users WHERE id = ?', [userId]);
    if (!user || !user.two_factor_secret) {
      return res.status(400).json({ error: 'Utilizatorul nu are 2FA configurat.' });
    }

    const step = 30;
    const nowSec = Math.floor(Date.now() / 1000);
    const remainingSeconds = step - (nowSec % step);
    const { generateTOTP } = require('./totp');
    const token = generateTOTP(user.two_factor_secret);

    res.json({
      success: true,
      token,
      remainingSeconds,
      username: user.username
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generator cod 2FA pentru admin (vizualizare live cod in panou fara telefon)
app.get('/api/admin/users/:id/current-token', requireAdmin, async (req, res) => {
  try {
    const user = await dbAsync.get('SELECT username, two_factor_secret FROM users WHERE id = ?', [req.params.id]);
    if (!user || !user.two_factor_secret) {
      return res.status(400).json({ error: 'Utilizatorul nu are cheie secretă 2FA.' });
    }
    const step = 30;
    const nowSec = Math.floor(Date.now() / 1000);
    const remainingSeconds = step - (nowSec % step);
    const { generateTOTP } = require('./totp');
    const token = generateTOTP(user.two_factor_secret);

    res.json({
      success: true,
      token,
      remainingSeconds,
      username: user.username
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.json({ user: null });
    }
    const user = await dbAsync.get(`
      SELECT u.id, u.username, u.display_name, u.first_name, u.last_name, u.phone, u.signature_email, u.email, u.role, u.job_title, u.hierarchy_id, u.imap_host, u.imap_port, u.imap_tls, u.imap_user, (CASE WHEN u.imap_pass IS NOT NULL AND u.imap_pass != '' THEN 1 ELSE 0 END) as has_imap_pass, u.smtp_host, u.smtp_port, u.smtp_secure, u.smtp_user, (CASE WHEN u.smtp_pass IS NOT NULL AND u.smtp_pass != '' THEN 1 ELSE 0 END) as has_smtp_pass, u.two_factor_enabled,
             h.name as hierarchy_name, h.color as hierarchy_color, h.level_depth
      FROM users u
      LEFT JOIN hierarchy_nodes h ON u.hierarchy_id = h.id
      WHERE u.id = ?
    `, [req.session.userId]);
    if (!user) {
      req.session.userId = null;
      return res.json({ user: null });
    }
    res.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        phone: user.phone || '',
        signatureEmail: user.signature_email || '',
        email: user.email,
        role: user.role,
        jobTitle: user.job_title,
        hierarchyId: user.hierarchy_id,
        hierarchyName: user.hierarchy_name,
        hierarchyColor: user.hierarchy_color,
        levelDepth: user.level_depth,
        twoFactorEnabled: Boolean(user.two_factor_enabled),
        imapHost: user.imap_host,
        imapPort: user.imap_port,
        imapTls: user.imap_tls,
        imapUser: user.imap_user,
        hasImapPass: Boolean(user.has_imap_pass),
        smtpHost: user.smtp_host,
        smtpPort: user.smtp_port,
        smtpSecure: user.smtp_secure,
        smtpUser: user.smtp_user,
        hasSmtpPass: Boolean(user.has_smtp_pass)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Deconectare utilizator
app.post('/api/auth/logout', (req, res) => {
  req.session.userId = null;
  res.json({ success: true });
});

// ========================================================
// 2. PANOU DE ADMINISTRARE CU PAROLĂ SEPARATĂ
// ========================================================

// Autentificare in administrare cu parola separata
app.post('/api/admin/login', async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ error: 'Parola de administrare este obligatorie.' });
    }

    const adminRow = await dbAsync.get('SELECT admin_password_hash FROM admin_settings WHERE id = 1');
    if (!adminRow) {
      return res.status(500).json({ error: 'Tabela de setări admin nu a fost inițializată.' });
    }

    const isMatch = bcrypt.compareSync(password, adminRow.admin_password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Parola de administrare este incorectă!' });
    }

    req.session.isAdmin = true;
    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      'Autentificare reușită în Panoul de Administrare (cu parolă dedicată).',
      'ADMIN_AUTH'
    ]);

    res.json({ success: true, isAdmin: true });
  } catch (err) {
    res.status(500).json({ error: 'Eroare la verificare parola admin: ' + err.message });
  }
});

// Verificare status admin
app.get('/api/admin/check', (req, res) => {
  res.json({ isAdmin: Boolean(req.session.isAdmin) });
});

// Deconectare din panoul de administrare
app.post('/api/admin/logout', (req, res) => {
  req.session.isAdmin = false;
  res.json({ success: true });
});

// Schimbare parola dedicată de administrare
app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 4) {
      return res.status(400).json({ error: 'Noua parolă de administrare trebuie să aibă minim 4 caractere.' });
    }

    const adminRow = await dbAsync.get('SELECT admin_password_hash FROM admin_settings WHERE id = 1');
    if (adminRow) {
      const match = bcrypt.compareSync(currentPassword, adminRow.admin_password_hash);
      if (!match) {
        return res.status(401).json({ error: 'Parola actuală de administrare este incorectă.' });
      }
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    await dbAsync.run('UPDATE admin_settings SET admin_password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1', [newHash]);
    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'WARN',
      'Parola dedicată a Panoului de Administrare a fost actualizată.',
      'ADMIN_SECURITY'
    ]);

    res.json({ success: true, message: 'Parola de administrare a fost actualizată cu succes!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET / PUT Semnătură E-mail Globală & per Nivel Ierarhic (Admin)
app.get('/api/admin/signature', async (req, res) => {
  try {
    const row = await dbAsync.get('SELECT default_signature FROM admin_settings WHERE id = 1');
    const nodes = await dbAsync.all('SELECT id, signature FROM hierarchy_nodes');
    const hierarchySignatures = {};
    for (const n of nodes) {
      if (n.signature) {
        hierarchySignatures[n.id] = n.signature;
      }
    }
    res.json({
      signature: (row && row.default_signature) || '',
      hierarchySignatures
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/signature', requireAdmin, async (req, res) => {
  try {
    const { signature, hierarchyId, hierarchySignatures } = req.body;

    // Actualizare pentru un singur nivel ierarhic
    if (hierarchyId !== undefined && hierarchyId !== null && hierarchyId !== '') {
      await dbAsync.run(
        'UPDATE hierarchy_nodes SET signature = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [signature || '', parseInt(hierarchyId)]
      );
      return res.json({ success: true, message: 'Semnătura nivelului ierarhic a fost salvată!' });
    }

    // Actualizare globală (implicită)
    if (signature !== undefined) {
      await dbAsync.run('UPDATE admin_settings SET default_signature = ? WHERE id = 1', [signature || '']);
    }

    // Actualizare în lot pentru mai multe nivele ierarhice
    if (hierarchySignatures && typeof hierarchySignatures === 'object') {
      for (const [nodeId, sigText] of Object.entries(hierarchySignatures)) {
        await dbAsync.run(
          'UPDATE hierarchy_nodes SET signature = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [sigText || '', parseInt(nodeId)]
        );
      }
    }

    res.json({ success: true, message: 'Semnăturile au fost salvate cu succes!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 3. STRUCTURI IERARHICE PE ORICATE NIVELE (UNLIMITED DEPTH)
// ========================================================

// Functie recursiva de calculare arbore ierarhic
function buildHierarchyTree(nodes, parentId = null) {
  return nodes
    .filter(node => node.parent_id === parentId)
    .sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id))
    .map(node => ({
      ...node,
      children: buildHierarchyTree(nodes, node.id)
    }));
}

// Returneaza structurile ierarhice (format arbore si format plat cu numarul de email-uri si utilizatori asignati)
app.get('/api/hierarchy', async (req, res) => {
  try {
    const allUsers = await dbAsync.all(`
      SELECT id, username, display_name, first_name, last_name, phone, signature_email, email, job_title, role, hierarchy_id 
      FROM users WHERE hierarchy_id IS NOT NULL
    `);

    const nodes = await dbAsync.all(`
      SELECT h.*, 
        (SELECT COUNT(*) FROM emails WHERE emails.hierarchy_id = h.id) as email_count
      FROM hierarchy_nodes h
      ORDER BY h.level_depth ASC, h.sort_order ASC, h.id ASC
    `);

    // Calculare email_count recursiv (insumeaza si descendentii)
    const emailCounts = {};
    nodes.forEach(n => { emailCounts[n.id] = n.email_count; });

    function getSubtreeEmailCount(nodeId) {
      let count = emailCounts[nodeId] || 0;
      const children = nodes.filter(n => n.parent_id === nodeId);
      for (const ch of children) {
        count += getSubtreeEmailCount(ch.id);
      }
      return count;
    }

    const enhancedNodes = nodes.map(n => ({
      ...n,
      total_emails: getSubtreeEmailCount(n.id),
      users: allUsers.filter(u => u.hierarchy_id === n.id)
    }));

    const tree = buildHierarchyTree(enhancedNodes, null);

    res.json({
      tree: tree,
      flat: enhancedNodes
    });
  } catch (err) {
    res.status(500).json({ error: 'Eroare la obținerea ierarhiei: ' + err.message });
  }
});

// Creare nod ierarhic (la radacina daca parent_id este null sau la orice adancime)
app.post('/api/hierarchy', requireAdmin, async (req, res) => {
  try {
    const { parent_id, name, code, description, color, icon } = req.body;
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Denumirea nivelului este obligatorie.' });
    }

    let level_depth = 1;
    if (parent_id) {
      const parent = await dbAsync.get('SELECT level_depth FROM hierarchy_nodes WHERE id = ?', [parent_id]);
      if (parent) {
        level_depth = parent.level_depth + 1;
      }
    }

    const result = await dbAsync.run(`
      INSERT INTO hierarchy_nodes (parent_id, name, code, description, level_depth, color, icon)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      parent_id ? parseInt(parent_id) : null,
      name.trim(),
      code ? code.trim() : null,
      description ? description.trim() : null,
      level_depth,
      color || '#3b82f6',
      icon || 'folder'
    ]);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Adăugat nivel ierarhic nou: "${name.trim()}" (Nivelul ${level_depth})`,
      'HIERARCHY'
    ]);

    res.json({ success: true, id: result.id, level_depth });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Editare denumire și proprietăți nivel ierarhic
app.put('/api/hierarchy/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description, color, icon, sort_order } = req.body;

    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Denumirea nu poate fi goală.' });
    }

    await dbAsync.run(`
      UPDATE hierarchy_nodes 
      SET name = ?, code = ?, description = ?, color = ?, icon = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      name.trim(),
      code ? code.trim() : null,
      description ? description.trim() : null,
      color || '#3b82f6',
      icon || 'folder',
      sort_order || 0,
      id
    ]);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Actualizată denumirea nivelului ID ${id} la "${name.trim()}".`,
      'HIERARCHY'
    ]);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Stergere nivel ierarhic si a tuturor subnivelelor sale
app.delete('/api/hierarchy/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    // Functie recursiva de colectare a ID-urilor descendente
    const allNodes = await dbAsync.all('SELECT id, parent_id FROM hierarchy_nodes');
    const idsToDelete = [parseInt(id)];

    function collectDescendants(parentId) {
      const children = allNodes.filter(n => n.parent_id === parentId);
      for (const ch of children) {
        idsToDelete.push(ch.id);
        collectDescendants(ch.id);
      }
    }
    collectDescendants(parseInt(id));

    const placeholders = idsToDelete.map(() => '?').join(',');

    // Deasociem email-urile de aceste nivele
    await dbAsync.run(`UPDATE emails SET hierarchy_id = NULL WHERE hierarchy_id IN (${placeholders})`, idsToDelete);

    // Stergem nodurile
    await dbAsync.run(`DELETE FROM hierarchy_nodes WHERE id IN (${placeholders})`, idsToDelete);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'WARN',
      `Șterse ${idsToDelete.length} noduri din ierarhie începând cu ID ${id}.`,
      'HIERARCHY'
    ]);

    res.json({ success: true, deletedCount: idsToDelete.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 4. GESTIUNE UTILIZATORI & CONFIGURARE GOOGLE 2FA
// ========================================================

// Lista utilizatori cu pozitie ierarhica inclusa (doar pentru admin)
app.get('/api/admin/users', requireAdmin, async (req, res) => {
  try {
    const users = await dbAsync.all(`
      SELECT u.id, u.username, u.display_name, u.first_name, u.last_name, u.phone, u.signature_email, u.email, u.role, u.job_title, u.hierarchy_id,
             u.imap_host, u.imap_port, u.imap_tls, u.imap_user, 
             (CASE WHEN u.imap_pass IS NOT NULL AND u.imap_pass != '' THEN 1 ELSE 0 END) as has_imap_pass,
             u.smtp_host, u.smtp_port, u.smtp_secure, u.smtp_user,
             (CASE WHEN u.smtp_pass IS NOT NULL AND u.smtp_pass != '' THEN 1 ELSE 0 END) as has_smtp_pass,
             u.two_factor_enabled, u.created_at, u.last_login,
             h.name as hierarchy_name, h.color as hierarchy_color, h.level_depth
      FROM users u
      LEFT JOIN hierarchy_nodes h ON u.hierarchy_id = h.id
      ORDER BY u.id ASC
    `);
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Adaugare utilizator cu pozitie ierarhica si functie
app.post('/api/admin/users', requireAdmin, async (req, res) => {
  try {
    const { username, display_name, first_name, last_name, phone, signature_email, password, email, role, job_title, hierarchy_id, imap_host, imap_port, imap_tls, imap_user, imap_pass, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass } = req.body;
    const computedDisplayName = (display_name && display_name.trim()) || [last_name, first_name].filter(Boolean).join(' ').trim();
    if (!username || !password || !computedDisplayName) {
      return res.status(400).json({ error: 'Numele de utilizator, numele afișat și parola sunt obligatorii.' });
    }

    const existing = await dbAsync.get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
    if (existing) {
      return res.status(400).json({ error: 'Acest nume de utilizator există deja.' });
    }

    const hId = (hierarchy_id === '' || hierarchy_id === null || hierarchy_id === undefined) ? null : parseInt(hierarchy_id);
    const passHash = bcrypt.hashSync(password, 10);
    const result = await dbAsync.run(`
      INSERT INTO users (username, display_name, first_name, last_name, phone, signature_email, password_hash, email, role, job_title, hierarchy_id, imap_host, imap_port, imap_tls, imap_user, imap_pass, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, two_factor_enabled)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `, [
      username.trim(),
      computedDisplayName,
      first_name ? first_name.trim() : '',
      last_name ? last_name.trim() : '',
      phone ? phone.trim() : '',
      signature_email ? signature_email.trim() : (email ? email.trim() : ''),
      passHash,
      email ? email.trim() : null,
      role || 'user',
      job_title ? job_title.trim() : null,
      hId,
      imap_host ? imap_host.trim() : null,
      imap_port ? parseInt(imap_port) : 993,
      imap_tls !== undefined ? (imap_tls ? 1 : 0) : 1,
      imap_user ? imap_user.trim() : null,
      imap_pass ? imap_pass.trim() : null,
      smtp_host ? smtp_host.trim() : null,
      smtp_port ? parseInt(smtp_port) : 465,
      smtp_secure !== undefined ? (smtp_secure ? 1 : 0) : 1,
      smtp_user ? smtp_user.trim() : null,
      smtp_pass ? smtp_pass.trim() : null
    ]);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Utilizator nou creat: ${username.trim()} (${computedDisplayName})`,
      'USER_MANAGEMENT'
    ]);

    res.json({ success: true, id: result.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Editare utilizator (inclusiv pozitie ierarhica, functie si date semnatura)
app.put('/api/admin/users/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { display_name, first_name, last_name, phone, signature_email, email, role, job_title, hierarchy_id, password, imap_host, imap_port, imap_tls, imap_user, imap_pass, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass } = req.body;

    const hId = (hierarchy_id === '' || hierarchy_id === null || hierarchy_id === undefined) ? null : parseInt(hierarchy_id);

    let query = `UPDATE users SET 
      display_name = ?, 
      first_name = ?,
      last_name = ?,
      phone = ?,
      signature_email = ?,
      email = ?, 
      role = ?, 
      job_title = ?, 
      hierarchy_id = ?, 
      imap_host = ?, 
      imap_port = ?, 
      imap_tls = ?, 
      imap_user = ?, 
      smtp_host = ?, 
      smtp_port = ?, 
      smtp_secure = ?, 
      smtp_user = ?`;
    let params = [
      display_name ? display_name.trim() : '',
      first_name !== undefined ? first_name.trim() : '',
      last_name !== undefined ? last_name.trim() : '',
      phone !== undefined ? phone.trim() : '',
      signature_email !== undefined ? signature_email.trim() : '',
      email ? email.trim() : null,
      role || 'user',
      job_title ? job_title.trim() : null,
      hId,
      imap_host ? imap_host.trim() : null,
      imap_port ? parseInt(imap_port) : 993,
      imap_tls !== undefined ? (imap_tls ? 1 : 0) : 1,
      imap_user ? imap_user.trim() : null,
      smtp_host ? smtp_host.trim() : null,
      smtp_port ? parseInt(smtp_port) : 465,
      smtp_secure !== undefined ? (smtp_secure ? 1 : 0) : 1,
      smtp_user !== undefined ? (smtp_user ? smtp_user.trim() : null) : null
    ];
    if (smtp_pass !== undefined && smtp_pass !== '') {
      query += ', smtp_pass = ?';
      params.push(smtp_pass.trim());
    }
    if (imap_pass !== undefined && imap_pass !== '') {
      query += ', imap_pass = ?';
      params.push(imap_pass.trim());
    }

    if (password && password.trim() !== '') {
      query += ', password_hash = ?';
      params.push(bcrypt.hashSync(password, 10));
    }

    query += ' WHERE id = ?';
    params.push(id);

    await dbAsync.run(query, params);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Actualizate datele utilizatorului ID ${id} (${display_name})`,
      'USER_MANAGEMENT'
    ]);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Editare date semnatura utilizator (Nume, Prenume, Mail, Telefon) direct din nivelele ierarhice - EXCLUSIV ADMIN
app.put('/api/admin/users/:id/signature-profile', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { first_name, last_name, signature_email, phone } = req.body;
    await dbAsync.run(
      `UPDATE users SET first_name = ?, last_name = ?, signature_email = ?, phone = ? WHERE id = ?`,
      [
        first_name ? first_name.trim() : '',
        last_name ? last_name.trim() : '',
        signature_email ? signature_email.trim() : '',
        phone ? phone.trim() : '',
        id
      ]
    );
    res.json({ success: true, message: 'Datele de semnătură ale utilizatorului au fost actualizate.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Stergere utilizator
app.delete('/api/admin/users/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await dbAsync.run('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Configurare / Generare secret si cod QR Google Authenticator pentru un utilizator
app.post('/api/admin/users/:id/setup-2fa', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const user = await dbAsync.get('SELECT username FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });
    }

    const secret = generateSecret();
    const otpAuthUrl = getOtpAuthUrl(user.username, secret, 'Înlocuitor Mail');
    const qrCodeDataUrl = await generateQRCodeDataUrl(otpAuthUrl);

    // Salvam secretul pregatit
    await dbAsync.run('UPDATE users SET two_factor_secret = ? WHERE id = ?', [secret, id]);

    res.json({
      success: true,
      secret: secret,
      otpAuthUrl: otpAuthUrl,
      qrCode: qrCodeDataUrl,
      username: user.username
    });
  } catch (err) {
    res.status(500).json({ error: 'Eroare la generare 2FA: ' + err.message });
  }
});

// Activare / Dezactivare comutator 2FA
app.post('/api/admin/users/:id/toggle-2fa', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { enabled } = req.body;

    const user = await dbAsync.get('SELECT two_factor_secret FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });
    }

    if (enabled && !user.two_factor_secret) {
      return res.status(400).json({ error: 'Trebuie mai întâi să generați cheia secretă și codul QR Google Authenticator.' });
    }

    await dbAsync.run('UPDATE users SET two_factor_enabled = ? WHERE id = ?', [enabled ? 1 : 0, id]);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Google 2FA a fost ${enabled ? 'ACTIVAT' : 'DEZACTIVAT'} pentru utilizatorul ID ${id}.`,
      '2FA_SECURITY'
    ]);

    res.json({ success: true, enabled: Boolean(enabled) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 5. CONFIGURARE ȘI SINCRONIZARE IMAP
// ========================================================

// Citire setari IMAP & SMTP
app.get('/api/settings/imap', async (req, res) => {
  try {
    const row = await dbAsync.get('SELECT id, host, port, tls, username, smtp_host, smtp_port, smtp_secure, smtp_user, (CASE WHEN smtp_pass IS NOT NULL AND smtp_pass != "" THEN 1 ELSE 0 END) as has_smtp_pass, (CASE WHEN password IS NOT NULL AND password != "" THEN 1 ELSE 0 END) as has_password, auto_sync, sync_interval, last_sync FROM imap_settings WHERE id = 1');
    res.json(row || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Salvare setari IMAP
app.post('/api/settings/imap', requireAdmin, async (req, res) => {
  try {
    const { host, port, tls, username, password, auto_sync, sync_interval } = req.body;

    let query = 'UPDATE imap_settings SET host = ?, port = ?, tls = ?, username = ?, auto_sync = ?, sync_interval = ?';
    let params = [host, parseInt(port) || 993, tls ? 1 : 0, username, auto_sync ? 1 : 0, parseInt(sync_interval) || 5];

    if (password && password.trim() !== '') {
      query += ', password = ?';
      params.push(password);
    }

    query += ' WHERE id = 1';
    await dbAsync.run(query, params);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ========================================================
// USER MAIL SETTINGS - fiecare utilizator isi poate configura propria casuta
// ========================================================

// GET setarile de mail & Out of Office ale utilizatorului curent
app.get('/api/user/mail-settings', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const user = await dbAsync.get(
      `SELECT imap_host, imap_port, imap_tls, imap_user,
              (CASE WHEN imap_pass IS NOT NULL AND imap_pass != '' THEN 1 ELSE 0 END) as has_imap_pass,
              smtp_host, smtp_port, smtp_secure, smtp_user,
              (CASE WHEN smtp_pass IS NOT NULL AND smtp_pass != '' THEN 1 ELSE 0 END) as has_smtp_pass,
              two_factor_enabled,
              (CASE WHEN two_factor_secret IS NOT NULL AND two_factor_secret != '' THEN 1 ELSE 0 END) as has_2fa_secret,
              ooo_enabled, ooo_subject, ooo_message, ooo_forward_to, ooo_start_date, ooo_end_date
       FROM users WHERE id = ?`,
      [req.session.userId]
    );
    if (!user) return res.status(404).json({ error: 'Utilizator negasit' });
    res.json({ settings: user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST salveaza setarile de mail & Out of Office ale utilizatorului curent
app.post('/api/user/mail-settings', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const {
      imap_host, imap_port, imap_tls, imap_user, imap_pass,
      smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass,
      ooo_enabled, ooo_subject, ooo_message, ooo_forward_to, ooo_start_date, ooo_end_date
    } = req.body;

    let query = `UPDATE users SET
      imap_host = ?, imap_port = ?, imap_tls = ?, imap_user = ?,
      smtp_host = ?, smtp_port = ?, smtp_secure = ?, smtp_user = ?`;
    let params = [
      imap_host || null,
      imap_port ? parseInt(imap_port) : 993,
      imap_tls !== undefined ? (imap_tls ? 1 : 0) : 1,
      imap_user ? imap_user.trim() : null,
      smtp_host || null,
      smtp_port ? parseInt(smtp_port) : 465,
      smtp_secure !== undefined ? (smtp_secure ? 1 : 0) : 1,
      smtp_user ? smtp_user.trim() : null
    ];

    if (ooo_enabled !== undefined) {
      query += ', ooo_enabled = ?, ooo_subject = ?, ooo_message = ?, ooo_forward_to = ?, ooo_start_date = ?, ooo_end_date = ?';
      params.push(
        ooo_enabled ? 1 : 0,
        ooo_subject !== undefined ? ooo_subject : 'Răspuns automat: Absent de la birou (Out of Office)',
        ooo_message !== undefined ? ooo_message : '',
        ooo_forward_to !== undefined ? ooo_forward_to.trim() : '',
        ooo_start_date || '',
        ooo_end_date || ''
      );
    }

    if (imap_pass && imap_pass.trim()) {
      query += ', imap_pass = ?';
      params.push(imap_pass.trim());
    }
    if (smtp_pass && smtp_pass.trim()) {
      query += ', smtp_pass = ?';
      params.push(smtp_pass.trim());
    }

    query += ' WHERE id = ?';
    params.push(req.session.userId);

    await dbAsync.run(query, params);
    res.json({ success: true, message: 'Setarile au fost salvate cu succes.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Self-service 2FA Setup pentru orice utilizator autentificat
app.post('/api/user/setup-2fa', requireUser, async (req, res) => {
  try {
    const user = await dbAsync.get('SELECT username FROM users WHERE id = ?', [req.session.userId]);
    if (!user) return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });

    const secret = generateSecret();
    const otpAuthUrl = getOtpAuthUrl(user.username, secret, 'Înlocuitor Mail');
    const qrCodeDataUrl = await generateQRCodeDataUrl(otpAuthUrl);

    await dbAsync.run('UPDATE users SET two_factor_secret = ? WHERE id = ?', [secret, req.session.userId]);
    res.json({ success: true, secret, otpAuthUrl, qrCode: qrCodeDataUrl, username: user.username });
  } catch (err) {
    res.status(500).json({ error: 'Eroare la generare 2FA: ' + err.message });
  }
});

app.post('/api/user/toggle-2fa', requireUser, async (req, res) => {
  try {
    const { enabled, token } = req.body;
    const user = await dbAsync.get('SELECT two_factor_secret FROM users WHERE id = ?', [req.session.userId]);
    if (!user) return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });

    if (enabled) {
      if (!user.two_factor_secret) {
        return res.status(400).json({ error: 'Generați mai întâi codul QR Google Authenticator.' });
      }
      if (token) {
        const clean = token.toString().replace(/\D/g, '');
        if (!verifyTOTP(clean, user.two_factor_secret, 4)) {
          return res.status(400).json({ error: 'Codul de verificare 2FA este incorect.' });
        }
      }
    }

    await dbAsync.run('UPDATE users SET two_factor_enabled = ? WHERE id = ?', [enabled ? 1 : 0, req.session.userId]);
    res.json({ success: true, enabled: Boolean(enabled) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Schimbare parola utilizator autentificat (cu parola curenta SAU cod 2FA)
app.post('/api/user/change-password', requireUser, async (req, res) => {
  try {
    const { currentPassword, twoFactorToken, newPassword } = req.body;
    if (!newPassword || newPassword.length < 4) {
      return res.status(400).json({ error: 'Noua parolă trebuie să aibă minim 4 caractere.' });
    }

    const user = await dbAsync.get('SELECT * FROM users WHERE id = ?', [req.session.userId]);
    if (!user) return res.status(404).json({ error: 'Utilizatorul nu a fost găsit.' });

    let authorized = false;
    if (twoFactorToken && user.two_factor_enabled && user.two_factor_secret) {
      const clean = twoFactorToken.toString().replace(/\D/g, '');
      authorized = verifyTOTP(clean, user.two_factor_secret, 4);
      if (!authorized) {
        return res.status(401).json({ error: 'Codul 2FA este incorect sau a expirat.' });
      }
    } else if (currentPassword) {
      authorized = bcrypt.compareSync(currentPassword, user.password_hash);
      if (!authorized) {
        return res.status(401).json({ error: 'Parola actuală este incorectă.' });
      }
    } else {
      return res.status(400).json({ error: 'Introduceți parola actuală sau codul 2FA.' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    await dbAsync.run('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, user.id]);
    res.json({ success: true, message: 'Parola a fost schimbată cu succes!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST testare conexiune IMAP pentru utilizatorul curent
app.post('/api/user/imap/test', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });

    // Acceptam ambele conventii: {host,port,tls,username,password} sau {imap_host,imap_port,...}
    const host = req.body.host || req.body.imap_host;
    const port = req.body.port || req.body.imap_port;
    const tls = req.body.tls !== undefined ? req.body.tls : req.body.imap_tls;
    const username = req.body.username || req.body.imap_user;
    const passRaw = req.body.password || req.body.imap_pass;

    // Daca parola lipseste din formular, o luam din baza de date
    let password = passRaw;
    if (!password || !String(password).trim()) {
      const user = await dbAsync.get('SELECT imap_pass FROM users WHERE id = ?', [req.session.userId]);
      if (user && user.imap_pass) password = user.imap_pass;
    }

    const settings = {
      host: host,
      port: parseInt(port) || 993,
      tls: tls !== undefined ? (tls ? true : false) : true,
      username: username,
      password: password
    };

    if (!settings.host || !settings.username || !settings.password) {
      return res.status(400).json({ success: false, error: 'Completati toate campurile: host, utilizator si parola.' });
    }

    const result = await testImapConnection(settings);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST testare conexiune SMTP pentru utilizatorul curent
app.post('/api/user/smtp/test', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });

    const host = req.body.host || req.body.smtp_host || 'mail.pbasig.ro';
    const port = parseInt(req.body.port || req.body.smtp_port) || 465;
    const secure = req.body.secure !== undefined ? req.body.secure : (req.body.smtp_secure !== undefined ? req.body.smtp_secure : 1);
    const username = req.body.username || req.body.smtp_user;
    let pass = req.body.password || req.body.smtp_pass;

    // Daca parola lipseste din formular, o luam din baza de date a utilizatorului
    if (!pass || !String(pass).trim()) {
      const user = await dbAsync.get('SELECT smtp_pass, imap_pass FROM users WHERE id = ?', [req.session.userId]);
      if (user) {
        pass = (user.smtp_pass && user.smtp_pass.trim()) ? user.smtp_pass : user.imap_pass;
      }
    }

    // Daca utilizatorul SMTP este gol, luam utilizatorul IMAP sau emailul
    let authUser = username;
    if (!authUser || !String(authUser).trim()) {
      const user = await dbAsync.get('SELECT imap_user, email FROM users WHERE id = ?', [req.session.userId]);
      if (user) {
        authUser = user.imap_user || user.email;
      }
    }

    const testRes = await testSmtpConnection({
      smtp_host: host,
      smtp_port: port,
      smtp_secure: secure,
      smtp_user: authUser,
      smtp_pass: pass
    });
    res.json(testRes);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Test live conexiune IMAP
app.post('/api/imap/test', requireAdmin, async (req, res) => {
  try {
    let settings = req.body;
    if (!settings.password) {
      const current = await dbAsync.get('SELECT password FROM imap_settings WHERE id = 1');
      if (current) settings.password = current.password;
    }

    const testRes = await testImapConnection(settings);
    res.json(testRes);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Declanșare sincronizare e-mailuri (CONFIDENȚIAL: utilizatorul își sincronizează strict contul propriu)
app.post('/api/imap/sync', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Trebuie să fiți autentificat cu un cont de utilizator pentru a vă sincroniza e-mailurile.' });
    }

    const targetUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [req.session.userId]);
    if (!targetUser) {
      return res.status(401).json({ error: 'Utilizatorul nu a fost găsit.' });
    }

    const globalSettings = await dbAsync.get('SELECT * FROM imap_settings WHERE id = 1') || {};

    const userSettings = {
      host: targetUser.imap_host || globalSettings.host,
      port: targetUser.imap_port || globalSettings.port || 993,
      tls: targetUser.imap_tls !== undefined ? (targetUser.imap_tls !== 0) : (globalSettings.tls !== 0),
      username: targetUser.imap_user || targetUser.email,
      password: targetUser.imap_pass
    };

    if (!userSettings.username || !userSettings.password) {
      return res.status(400).json({
        error: 'Căsuța dvs. IMAP nu are configurat utilizatorul sau parola. Apăsați pe butonul "Căsuța Mea" pentru a introduce datele contului dvs.'
      });
    }

    const syncRes = await syncImap(userSettings, targetUser);
    res.json(syncRes);
  } catch (err) {
    res.status(500).json({ error: 'Eroare la sincronizare: ' + err.message });
  }
});


// ========================================================
// 5.1 GESTIUNE SETĂRI SMTP GLOBALE & TEST CONEXIUNE
// ========================================================

app.get("/api/settings/mail", requireAdmin, async (req, res) => {
  try {
    const row = await dbAsync.get(`
      SELECT id, host, port, tls, username, 
             smtp_host, smtp_port, smtp_secure, smtp_user, 
             mail_service_type, resend_api_key, brevo_api_key, api_sender_email,
             (CASE WHEN resend_api_key IS NOT NULL AND resend_api_key != '' THEN 1 ELSE 0 END) as has_resend_key,
             (CASE WHEN brevo_api_key IS NOT NULL AND brevo_api_key != '' THEN 1 ELSE 0 END) as has_brevo_key,
             auto_sync, sync_interval, last_sync 
      FROM imap_settings WHERE id = 1
    `);
    res.json({ settings: row || {} });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/settings/mail", requireAdmin, async (req, res) => {
  try {
    const {
      host, port, tls, username, password,
      smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass,
      mail_service_type, resend_api_key, brevo_api_key, api_sender_email,
      auto_sync, sync_interval
    } = req.body;

    let query = "UPDATE imap_settings SET host = ?, port = ?, tls = ?, username = ?, smtp_host = ?, smtp_port = ?, smtp_secure = ?, smtp_user = ?, mail_service_type = ?, api_sender_email = ?, auto_sync = ?, sync_interval = ?";
    let params = [
      host,
      parseInt(port) || 993,
      tls ? 1 : 0,
      username || "",
      smtp_host || "",
      parseInt(smtp_port) || 465,
      smtp_secure ? 1 : 0,
      smtp_user || "",
      mail_service_type || "smtp",
      api_sender_email || "",
      auto_sync ? 1 : 0,
      parseInt(sync_interval) || 5
    ];

    if (password && password.trim() !== "") {
      query += ", password = ?";
      params.push(password.trim());
    }
    if (smtp_pass && smtp_pass.trim() !== "") {
      query += ", smtp_pass = ?";
      params.push(smtp_pass.trim());
    }
    if (resend_api_key !== undefined && resend_api_key.trim() !== "") {
      query += ", resend_api_key = ?";
      params.push(resend_api_key.trim());
    }
    if (brevo_api_key !== undefined && brevo_api_key.trim() !== "") {
      query += ", brevo_api_key = ?";
      params.push(brevo_api_key.trim());
    }

    query += " WHERE id = 1";
    await dbAsync.run(query, params);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/smtp/test", requireAdmin, async (req, res) => {
  try {
    let settings = req.body;
    const cur = await dbAsync.get("SELECT smtp_pass, password, resend_api_key, brevo_api_key FROM imap_settings WHERE id = 1");
    if (cur) {
      if (!settings.smtp_pass) settings.smtp_pass = cur.smtp_pass || cur.password;
      if (!settings.resend_api_key) settings.resend_api_key = cur.resend_api_key;
      if (!settings.brevo_api_key) settings.brevo_api_key = cur.brevo_api_key;
    }
    const testRes = await testSmtpConnection(settings);
    res.json(testRes);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ========================================================
// 5.2 ÎNCĂRCARE DOCUMENTE (TRANSFORMARE ÎN LINK-URI SECURIZATE)
// ========================================================

app.post("/api/documents/upload", upload.array("documents", 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "Nu a fost încărcat niciun fișier." });
    }

    const userId = req.session.userId || null;
    const uploadedDocs = [];

    for (const file of req.files) {
      const downloadToken = crypto.randomBytes(24).toString("hex");
      const result = await dbAsync.run(`
        INSERT INTO uploaded_documents 
          (download_token, original_filename, stored_filename, file_size, mime_type, uploader_user_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        downloadToken,
        file.originalname,
        file.filename,
        file.size,
        file.mimetype,
        userId
      ]);

      uploadedDocs.push({
        id: result.id,
        download_token: downloadToken,
        original_filename: file.originalname,
        file_size: file.size,
        mime_type: file.mimetype
      });
    }

    res.json({ success: true, documents: uploadedDocs });
  } catch (err) {
    console.error("[Upload] Eroare la încărcare documente:", err);
    res.status(500).json({ error: "Eroare la procesarea documentelor: " + err.message });
  }
});

// Endpoint public de descărcare fișier securizat
app.get("/api/documents/download/:token", async (req, res) => {
  try {
    const { token } = req.params;
    const doc = await dbAsync.get("SELECT * FROM uploaded_documents WHERE download_token = ?", [token]);
    if (!doc) {
      return res.status(404).send("Documentul solicitat nu a fost găsit sau link-ul a expirat.");
    }

    const filePath = path.join(uploadsDir, doc.stored_filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).send("Fișierul nu mai există pe server.");
    }

    // Incrementare contor descărcări
    await dbAsync.run("UPDATE uploaded_documents SET download_count = download_count + 1 WHERE id = ?", [doc.id]);

    // Folosim dotfiles: 'allow' deoarece directorul ~/.inlocuitor_mail_simplificat incepe cu punct
    res.download(filePath, doc.original_filename, { dotfiles: "allow" }, (err) => {
      if (err) {
        console.error("[Download Error]:", err);
        if (!res.headersSent) {
          try {
            res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(doc.original_filename)}"`);
            if (doc.mime_type) res.setHeader("Content-Type", doc.mime_type);
            const stream = fs.createReadStream(filePath);
            stream.pipe(res);
          } catch (streamErr) {
            res.status(500).send("Eroare la descărcare: " + streamErr.message);
          }
        }
      }
    });
  } catch (err) {
    res.status(500).send("Eroare la descărcare: " + err.message);
  }
});

// ========================================================
// 5.3 TRIMITERE E-MAIL (OUTGOING CU LINK-URI AUTOMATE)
// ========================================================

app.post("/api/mail/send", async (req, res) => {
  try {
    const { to, cc, subject, bodyHtml, bodyText, documentIds, hierarchyId, draftId } = req.body;
    if (!to) {
      return res.status(400).json({ error: "Destinatarul (To) este obligatoriu." });
    }

    // Setări globale
    const settings = await dbAsync.get("SELECT * FROM imap_settings WHERE id = 1") || {};

    // Utilizator curent
    let user = null;
    if (req.session.userId) {
      user = await dbAsync.get("SELECT * FROM users WHERE id = ?", [req.session.userId]);
    }

    // Preluam documentele încărcate dacă există
    let documents = [];
    if (documentIds && Array.isArray(documentIds) && documentIds.length > 0) {
      const placeholders = documentIds.map(() => "?").join(",");
      documents = await dbAsync.all(`SELECT * FROM uploaded_documents WHERE id IN (${placeholders})`, documentIds);
    }

    // Construim URL-ul de bază al serverului
    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const hostHeader = req.headers["x-forwarded-host"] || req.headers.host;
    const reqBaseUrl = process.env.APP_URL
      || process.env.RENDER_EXTERNAL_URL
      || `${protocol}://${hostHeader}`;

    const sendResult = await sendEmailWithLinks({
      settings,
      user,
      to,
      cc,
      subject,
      bodyHtml,
      bodyText,
      documents,
      reqBaseUrl
    });

    // Salvăm o copie în tabela emails pentru istoric / ierarhie
    const messageId = sendResult.messageId || `sent-${Date.now()}@local`;
    const senderName = user ? user.display_name : "Sistem";
    const senderEmail = sendResult.sender;
    const targetHierarchyId = hierarchyId || (user ? user.hierarchy_id : null);

    const attachmentsMeta = documents.map(d => ({
      filename: d.original_filename,
      size: d.file_size,
      download_token: d.download_token
    }));

    const insEmail = await dbAsync.run(`
      INSERT INTO emails 
        (message_id, folder, sender_name, sender_email, recipient, cc, subject, body_text, body_html, hierarchy_id, is_read, attachments_json, user_id)
      VALUES (?, 'SENT', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `, [
      messageId,
      senderName,
      senderEmail,
      to,
      cc || "",
      subject,
      bodyText || "",
      bodyHtml || "",
      targetHierarchyId,
      JSON.stringify(attachmentsMeta),
      user ? user.id : null
    ]);

    // Daca s-a trimis dintr-o ciorna, stergem ciorna
    if (draftId && user) {
      await dbAsync.run("DELETE FROM emails WHERE id = ? AND folder = 'DRAFTS' AND user_id = ?", [draftId, user.id]);
    }

    // Adaugam automat destinatarii (To si CC) in Address Book
    if (user) {
      const sentContacts = [
        ...extractAddressesFromInput(to),
        ...extractAddressesFromInput(cc)
      ];
      await harvestContactsToAddressBook(sentContacts, user.id);
    }

    // Asociem email_id cu documentele încărcate
    if (documents.length > 0) {
      const placeholders = documents.map(() => "?").join(",");
      await dbAsync.run(`UPDATE uploaded_documents SET email_id = ? WHERE id IN (${placeholders})`, [insEmail.id, ...documents.map(d => d.id)]);
    }

    await dbAsync.run("INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)", [
      "INFO",
      `E-mail trimis cu succes către ${to}. Subiect: ${subject || "(fără)"}. Documente transformate în link: ${documents.length}`,
      "SMTP_SEND"
    ]);

    res.json({
      success: true,
      messageId: sendResult.messageId,
      documentsCount: documents.length
    });
  } catch (err) {
    console.error("[SMTP Send Error]:", err);
    res.status(500).json({ error: "Eroare la trimiterea e-mailului: " + err.message });
  }
});

// Salvare / Actualizare Ciorna (Draft)
app.post("/api/drafts", async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: "Neautentificat" });
    const { draftId, to, cc, subject, bodyText, bodyHtml, hierarchyId, documentIds } = req.body;
    const user = await dbAsync.get("SELECT * FROM users WHERE id = ?", [req.session.userId]);
    if (!user) return res.status(401).json({ error: "Utilizator negăsit." });

    let attachmentsMeta = [];
    if (documentIds && Array.isArray(documentIds) && documentIds.length > 0) {
      const placeholders = documentIds.map(() => "?").join(",");
      const docs = await dbAsync.all(`SELECT * FROM uploaded_documents WHERE id IN (${placeholders})`, documentIds);
      attachmentsMeta = docs.map(d => ({
        id: d.id,
        filename: d.original_filename,
        size: d.file_size,
        download_token: d.download_token
      }));
    }

    const senderEmail = user.signature_email || user.email || user.imap_user || user.username;
    const targetHId = hierarchyId || null;

    if (draftId) {
      await dbAsync.run(`
        UPDATE emails SET
          recipient = ?, cc = ?, subject = ?, body_text = ?, body_html = ?, hierarchy_id = ?, attachments_json = ?, date_received = CURRENT_TIMESTAMP
        WHERE id = ? AND folder = 'DRAFTS' AND user_id = ?
      `, [
        to || "",
        cc || "",
        subject || "(Ciornă fără subiect)",
        bodyText || "",
        bodyHtml || "",
        targetHId,
        JSON.stringify(attachmentsMeta),
        draftId,
        user.id
      ]);
      return res.json({ success: true, draftId: parseInt(draftId) });
    }

    const ins = await dbAsync.run(`
      INSERT INTO emails
        (message_id, folder, sender_name, sender_email, recipient, cc, subject, body_text, body_html, hierarchy_id, is_read, attachments_json, user_id)
      VALUES (?, 'DRAFTS', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `, [
      `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@local`,
      user.display_name,
      senderEmail,
      to || "",
      cc || "",
      subject || "(Ciornă fără subiect)",
      bodyText || "",
      bodyHtml || "",
      targetHId,
      JSON.stringify(attachmentsMeta),
      user.id
    ]);

    res.json({ success: true, draftId: ins.id });
  } catch (err) {
    res.status(500).json({ error: "Eroare la salvarea ciornei: " + err.message });
  }
});

// ========================================================
// 6. GESTIUNE EMAIL-URI & ASOCIERE IERARHICĂ
// ========================================================

// Lista email-uri cu filtrare după nod ierarhic, căutare și stare
app.get('/api/emails', async (req, res) => {
  try {
    // PROTECȚIE & CONFIDENȚIALITATE: Doar utilizatorul autentificat are acces exclusiv la mailurile sale!
    if (!req.session.userId) {
      return res.json({ emails: [] });
    }

    const { hierarchy_id, folder, search, unread, flagged } = req.query;

    let query = `
      SELECT e.id, e.message_id, e.folder, e.sender_name, e.sender_email, e.recipient, e.cc, e.subject, 
             SUBSTR(e.body_text, 1, 150) as body_snippet,
             e.date_received, e.hierarchy_id, e.is_read, e.is_flagged, e.attachments_json,
             e.claimed_by_user_id, u_claim.display_name as claimed_by_name,
             h.name as hierarchy_name, h.color as hierarchy_color, h.level_depth
      FROM emails e
      LEFT JOIN hierarchy_nodes h ON e.hierarchy_id = h.id
      LEFT JOIN users u_claim ON e.claimed_by_user_id = u_claim.id
      WHERE (e.user_id = ? OR e.user_id IS NULL)
    `;
    const params = [req.session.userId];

    if (folder && folder.trim() !== '') {
      query += ' AND e.folder = ?';
      params.push(folder.trim());
    } else {
      // Cand nu suntem explicit in TRASH, DRAFTS sau SPAM, le excludem din vizualizarile principale
      query += " AND (e.folder IS NULL OR e.folder NOT IN ('TRASH', 'DRAFTS', 'SPAM'))";
    }

    if (hierarchy_id !== undefined && hierarchy_id !== '') {
      if (hierarchy_id === 'unassigned') {
        query += ' AND e.hierarchy_id IS NULL';
      } else {
        // Includem si toate subnivelele nodului selectat
        const allNodes = await dbAsync.all('SELECT id, parent_id FROM hierarchy_nodes');
        const targetIds = [parseInt(hierarchy_id)];

        function addChildren(pid) {
          const ch = allNodes.filter(n => n.parent_id === pid);
          for (const item of ch) {
            targetIds.push(item.id);
            addChildren(item.id);
          }
        }
        addChildren(parseInt(hierarchy_id));

        const ph = targetIds.map(() => '?').join(',');
        query += ` AND e.hierarchy_id IN (${ph})`;
        params.push(...targetIds);
      }
    }

    if (search && search.trim() !== '') {
      query += ' AND (e.subject LIKE ? OR e.sender_name LIKE ? OR e.sender_email LIKE ? OR e.body_text LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s);
    }

    if (unread === '1') {
      query += ' AND e.is_read = 0';
    }

    if (flagged === '1') {
      query += ' AND e.is_flagged = 1';
    }

    query += ' ORDER BY e.date_received DESC LIMIT 100';

    const emails = await dbAsync.all(query, params);
    res.json({ emails });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Detalii email individual
app.get('/api/emails/:id', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const email = await dbAsync.get(`
      SELECT e.*, 
             h.name as hierarchy_name, h.color as hierarchy_color, h.level_depth,
             u_claim.display_name as claimed_by_name
      FROM emails e
      LEFT JOIN hierarchy_nodes h ON e.hierarchy_id = h.id
      LEFT JOIN users u_claim ON e.claimed_by_user_id = u_claim.id
      WHERE e.id = ? AND (e.user_id = ? OR e.user_id IS NULL)
    `, [req.params.id, req.session.userId]);

    if (!email) {
      return res.status(404).json({ error: 'Mesajul nu a fost găsit.' });
    }

    // Marcare automata ca citit
    if (!email.is_read) {
      await dbAsync.run('UPDATE emails SET is_read = 1 WHERE id = ?', [email.id]);
      email.is_read = 1;
    }

    res.json({ email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Asociere email la un nivel din structura ierarhica
app.put('/api/emails/:id/hierarchy', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Trebuie să fiți autentificat." });
    }
    const { id } = req.params;
    const { hierarchy_id } = req.body;
    // Verificam ca emailul apartine utilizatorului
    const checkEmail = await dbAsync.get("SELECT id FROM emails WHERE id = ? AND user_id = ?", [id, req.session.userId]);
    if (!checkEmail) {
      return res.status(403).json({ error: "Nu aveți permisiunea de a modifica acest e-mail." });
    }

    const targetHId = (hierarchy_id === null || hierarchy_id === '' || hierarchy_id === 'none') ? null : parseInt(hierarchy_id);

    await dbAsync.run('UPDATE emails SET hierarchy_id = ? WHERE id = ?', [targetHId, id]);

    let levelName = 'Neclasificat';
    if (targetHId) {
      const node = await dbAsync.get('SELECT name, level_depth FROM hierarchy_nodes WHERE id = ?', [targetHId]);
      if (node) levelName = `${node.name} (Nivel ${node.level_depth})`;
    }

    res.json({ success: true, hierarchy_id: targetHId, hierarchy_name: levelName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Marcare citit / necitit / stelat
app.put('/api/emails/:id/status', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Trebuie să fiți autentificat." });
    }
    const { id } = req.params;
    const { is_read, is_flagged } = req.body;
    // Verificam ca emailul apartine utilizatorului
    const checkEmail = await dbAsync.get("SELECT id FROM emails WHERE id = ? AND user_id = ?", [id, req.session.userId]);
    if (!checkEmail) {
      return res.status(403).json({ error: "Nu aveți acces la acest e-mail." });
    }

    if (is_read !== undefined) {
      await dbAsync.run('UPDATE emails SET is_read = ? WHERE id = ?', [is_read ? 1 : 0, id]);
    }
    if (is_flagged !== undefined) {
      await dbAsync.run('UPDATE emails SET is_flagged = ? WHERE id = ?', [is_flagged ? 1 : 0, id]);
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Functie helper pentru stergere definitiva (inclusiv IMAP cu exceptii)
async function permanentlyDeleteEmail(email, userId) {
  const senderDomain = email.sender_email ? email.sender_email.split('@').pop().toLowerCase() : '';
  await dbAsync.run(
    'INSERT OR IGNORE INTO deleted_emails (message_id, uid, user_id, sender_email) VALUES (?, ?, ?, ?)',
    [email.message_id, email.uid, userId, email.sender_email]
  );

  let deletedFromImap = false;
  let isException = false;
  if (senderDomain) {
    const exception = await dbAsync.get(
      'SELECT id FROM delete_exceptions WHERE LOWER(domain) = ?',
      [senderDomain]
    );
    isException = Boolean(exception);
  }

  if (!isException && email.uid) {
    try {
      const targetUser = await dbAsync.get('SELECT * FROM users WHERE id = ?', [userId]);
      const globalSettings = await dbAsync.get('SELECT * FROM imap_settings WHERE id = 1') || {};

      const userImapSettings = {
        host: targetUser.imap_host || globalSettings.host,
        port: targetUser.imap_port || globalSettings.port || 993,
        tls: targetUser.imap_tls !== undefined ? (targetUser.imap_tls !== 0) : (globalSettings.tls !== 0),
        username: targetUser.imap_user || targetUser.email,
        password: targetUser.imap_pass
      };

      if (userImapSettings.username && userImapSettings.password) {
        const { deleteFromImap } = require('./imap');
        const imapResult = await deleteFromImap(userImapSettings, email.uid);
        deletedFromImap = imapResult.success;
      }
    } catch (imapErr) {
      console.error('[DELETE] Eroare la stergerea din IMAP:', imapErr.message);
    }
  }

  if (deletedFromImap) {
    await dbAsync.run(
      'UPDATE deleted_emails SET deleted_from_imap = 1 WHERE message_id = ? AND user_id = ?',
      [email.message_id, userId]
    );
  }

  await dbAsync.run('DELETE FROM emails WHERE id = ? AND (user_id = ? OR user_id IS NULL)', [email.id, userId]);

  await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
    'INFO',
    `E-mail șters definitiv: "${email.message_id}" de la ${email.sender_email || 'necunoscut'}${isException ? ' (domeniu protejat - neșters din IMAP)' : deletedFromImap ? ' (șters și din IMAP)' : ' (doar local)'}`,
    'EMAIL_DELETE'
  ]);

  return { deletedFromImap, isException };
}

// Stergere email (mutare in Mesaje Sterse / TRASH, iar din TRASH stergere definitiva)
app.delete('/api/emails/:id', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: "Trebuie să fiți autentificat." });
    }

    const email = await dbAsync.get(
      'SELECT id, message_id, uid, folder, sender_email, user_id FROM emails WHERE id = ? AND (user_id = ? OR user_id IS NULL)',
      [req.params.id, req.session.userId]
    );
    if (!email) {
      return res.status(404).json({ error: "E-mailul nu a fost găsit." });
    }

    // Daca nu este inca in TRASH si nu s-a cerut explicit stergerea definitiva, il mutam in Mesaje Sterse (TRASH)
    if (email.folder !== 'TRASH' && req.query.permanent !== '1') {
      await dbAsync.run(
        "UPDATE emails SET previous_folder = ?, folder = 'TRASH' WHERE id = ?",
        [email.folder || 'INBOX', email.id]
      );
      return res.json({
        success: true,
        moved_to_trash: true
      });
    }

    const { deletedFromImap, isException } = await permanentlyDeleteEmail(email, req.session.userId);

    res.json({
      success: true,
      deleted_from_imap: deletedFromImap,
      is_protected_domain: isException,
      moved_to_trash: false
    });
  } catch (err) {
    console.error('[DELETE] Eroare:', err);
    res.status(500).json({ error: err.message });
  }
});

// Restaurare email din Mesaje Sterse (TRASH)
app.put('/api/emails/:id/restore', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: "Trebuie să fiți autentificat." });
    const email = await dbAsync.get(
      'SELECT id, previous_folder FROM emails WHERE id = ? AND (user_id = ? OR user_id IS NULL)',
      [req.params.id, req.session.userId]
    );
    if (!email) return res.status(404).json({ error: "E-mailul nu a fost găsit." });

    const target = (email.previous_folder && email.previous_folder !== 'TRASH') ? email.previous_folder : 'INBOX';
    await dbAsync.run('UPDATE emails SET folder = ? WHERE id = ?', [target, email.id]);
    res.json({ success: true, restored_folder: target });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Golire completa Mesaje Sterse (TRASH)
app.post('/api/emails/empty-trash', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: "Trebuie să fiți autentificat." });
    const trashEmails = await dbAsync.all(
      "SELECT id, message_id, uid, sender_email, user_id FROM emails WHERE folder = 'TRASH' AND (user_id = ? OR user_id IS NULL)",
      [req.session.userId]
    );
    for (const em of trashEmails) {
      await permanentlyDeleteEmail(em, req.session.userId);
    }
    res.json({ success: true, deletedCount: trashEmails.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 6B. EXCEPȚII DE LA ȘTERGERE (Domenii protejate)
// ========================================================

// Lista exceptii
app.get('/api/admin/delete-exceptions', requireAdmin, async (req, res) => {
  try {
    const exceptions = await dbAsync.all('SELECT * FROM delete_exceptions ORDER BY domain ASC');
    res.json({ exceptions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Adaugare exceptie
app.post('/api/admin/delete-exceptions', requireAdmin, async (req, res) => {
  try {
    const { domain, description } = req.body;
    if (!domain || !domain.trim()) {
      return res.status(400).json({ error: 'Domeniul este obligatoriu.' });
    }
    const cleanDomain = domain.trim().toLowerCase().replace(/^@/, '');

    // Verificam daca exista deja
    const existing = await dbAsync.get('SELECT id FROM delete_exceptions WHERE LOWER(domain) = ?', [cleanDomain]);
    if (existing) {
      return res.status(409).json({ error: `Domeniul "${cleanDomain}" există deja în lista de excepții.` });
    }

    const result = await dbAsync.run(
      'INSERT INTO delete_exceptions (domain, description) VALUES (?, ?)',
      [cleanDomain, description || '']
    );

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Domeniu adăugat la excepții de la ștergere: ${cleanDomain}`,
      'ADMIN'
    ]);

    res.json({ success: true, id: result.id, domain: cleanDomain });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Stergere exceptie
app.delete('/api/admin/delete-exceptions/:id', requireAdmin, async (req, res) => {
  try {
    const exception = await dbAsync.get('SELECT domain FROM delete_exceptions WHERE id = ?', [req.params.id]);
    if (!exception) {
      return res.status(404).json({ error: 'Excepția nu a fost găsită.' });
    }

    await dbAsync.run('DELETE FROM delete_exceptions WHERE id = ?', [req.params.id]);

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Domeniu eliminat din excepții de la ștergere: ${exception.domain}`,
      'ADMIN'
    ]);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 6C. AGENDA DE CONTACTE (Globale Admin & Personale)
// ========================================================

// GET contacte (contactele globale + contactele proprii ale utilizatorului)
app.get('/api/contacts', async (req, res) => {
  try {
    const userId = req.session.userId || 0;
    const { search, group } = req.query;

    let query = `
      SELECT c.*, 
             u.display_name as creator_name
      FROM contacts c
      LEFT JOIN users u ON c.user_id = u.id
      WHERE (c.is_global = 1 OR c.user_id = ?)
    `;
    const params = [userId];

    if (group && group.trim() !== '') {
      query += ' AND c.group_name = ?';
      params.push(group.trim());
    }

    if (search && search.trim() !== '') {
      const s = `%${search.trim()}%`;
      query += ' AND (c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.company LIKE ?)';
      params.push(s, s, s, s);
    }

    query += ' ORDER BY c.is_global DESC, c.name ASC';
    const contacts = await dbAsync.all(query, params);
    res.json({ contacts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST adaugare contact
app.post('/api/contacts', async (req, res) => {
  try {
    const { name, email, phone, company, notes, group_name, is_global } = req.body;
    if (!name || !email) {
      return res.status(400).json({ error: 'Numele și adresa de e-mail sunt obligatorii.' });
    }

    const userId = req.session.userId || null;
    const isAdmin = Boolean(req.session.isAdmin);
    // Doar adminul poate bifa is_global = 1
    const globalFlag = (is_global && isAdmin) ? 1 : 0;

    // Verificam sa nu duplicam adresa in Address Book-ul utilizatorului
    const cleanEmail = email.trim().toLowerCase();
    const existingContact = userId
      ? await dbAsync.get('SELECT id FROM contacts WHERE LOWER(email) = ? AND (user_id = ? OR is_global = 1)', [cleanEmail, userId])
      : await dbAsync.get('SELECT id FROM contacts WHERE LOWER(email) = ? AND is_global = 1', [cleanEmail]);

    if (existingContact) {
      return res.json({ success: true, id: existingContact.id, alreadyExists: true });
    }

    const result = await dbAsync.run(`
      INSERT INTO contacts (name, email, phone, company, notes, group_name, is_global, source, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?)
    `, [
      name.trim(),
      email.trim(),
      phone ? phone.trim() : '',
      company ? company.trim() : '',
      notes ? notes.trim() : '',
      group_name ? group_name.trim() : '',
      globalFlag,
      userId
    ]);

    res.json({ success: true, id: result.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT editare contact
app.put('/api/contacts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, company, notes, group_name, is_global } = req.body;
    const userId = req.session.userId || 0;
    const isAdmin = Boolean(req.session.isAdmin);

    const contact = await dbAsync.get('SELECT * FROM contacts WHERE id = ?', [id]);
    if (!contact) {
      return res.status(404).json({ error: 'Contactul nu a fost găsit.' });
    }

    // Permisiuni: proprietarul sau adminul
    if (!isAdmin && contact.user_id !== userId) {
      return res.status(403).json({ error: 'Nu aveți permisiunea de a edita acest contact.' });
    }

    const globalFlag = isAdmin ? (is_global !== undefined ? (is_global ? 1 : 0) : contact.is_global) : contact.is_global;

    await dbAsync.run(`
      UPDATE contacts 
      SET name = ?, email = ?, phone = ?, company = ?, notes = ?, group_name = ?, is_global = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      name ? name.trim() : contact.name,
      email ? email.trim() : contact.email,
      phone !== undefined ? phone.trim() : contact.phone,
      company !== undefined ? company.trim() : contact.company,
      notes !== undefined ? notes.trim() : contact.notes,
      group_name !== undefined ? group_name.trim() : contact.group_name,
      globalFlag,
      id
    ]);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE stergere contact
app.delete('/api/contacts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.session.userId || 0;
    const isAdmin = Boolean(req.session.isAdmin);

    const contact = await dbAsync.get('SELECT * FROM contacts WHERE id = ?', [id]);
    if (!contact) {
      return res.status(404).json({ error: 'Contactul nu a fost găsit.' });
    }

    if (!isAdmin && contact.user_id !== userId) {
      return res.status(403).json({ error: 'Nu aveți permisiunea de a șterge acest contact.' });
    }

    await dbAsync.run('DELETE FROM contacts WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Export contacte CSV
app.get('/api/contacts/export/csv', async (req, res) => {
  try {
    const userId = req.session.userId || 0;
    const contacts = await dbAsync.all(
      'SELECT name, email, phone, company, group_name, notes FROM contacts WHERE (is_global = 1 OR user_id = ?) ORDER BY name ASC',
      [userId]
    );

    let csv = 'Nume,Email,Telefon,Companie,Grup,Note\r\n';
    contacts.forEach(c => {
      const escape = (str) => `"${(str || '').replace(/"/g, '""')}"`;
      csv += `${escape(c.name)},${escape(c.email)},${escape(c.phone)},${escape(c.company)},${escape(c.group_name)},${escape(c.notes)}\r\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="contacte-agenda.csv"');
    res.send('\uFEFF' + csv);
  } catch (err) {
    res.status(500).send('Eroare export: ' + err.message);
  }
});

// Import contacte din CSV simplu / text
app.post('/api/contacts/import', async (req, res) => {
  try {
    const { items, is_global } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Lista de contacte este goală.' });
    }

    const userId = req.session.userId || null;
    const isAdmin = Boolean(req.session.isAdmin);
    const globalFlag = (is_global && isAdmin) ? 1 : 0;

    let importedCount = 0;
    for (const item of items) {
      if (item.name && item.email) {
        await dbAsync.run(`
          INSERT INTO contacts (name, email, phone, company, group_name, notes, is_global, user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          item.name.trim(),
          item.email.trim(),
          (item.phone || '').trim(),
          (item.company || '').trim(),
          (item.group_name || '').trim(),
          (item.notes || '').trim(),
          globalFlag,
          userId
        ]);
        importedCount++;
      }
    }

    res.json({ success: true, count: importedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Scanare automata a email-urilor existente pentru extragerea tuturor adreselor (From, To, CC) in Address Book
app.post('/api/contacts/harvest', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const rows = await dbAsync.all(
      'SELECT sender_name, sender_email, recipient, cc FROM emails WHERE (user_id = ? OR user_id IS NULL)',
      [req.session.userId]
    );

    const allAddresses = [];
    for (const r of rows) {
      if (r.sender_email) {
        allAddresses.push({ email: r.sender_email, name: r.sender_name || '' });
      }
      if (r.recipient) {
        allAddresses.push(...extractAddressesFromInput(r.recipient));
      }
      if (r.cc) {
        allAddresses.push(...extractAddressesFromInput(r.cc));
      }
    }

    const addedCount = await harvestContactsToAddressBook(allAddresses, req.session.userId);
    res.json({ success: true, addedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 6D. PRELUARE E-MAILURI ÎN ECHIPĂ (CLAIM / IN-PROGRESS)
// ========================================================

// Preluare e-mail de catre un utilizator sau eliberare
app.put('/api/emails/:id/claim', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Trebuie să fiți autentificat.' });
    }

    const { id } = req.params;
    const { release } = req.body; // true daca se elibereaza

    const email = await dbAsync.get('SELECT id, subject, claimed_by_user_id FROM emails WHERE id = ?', [id]);
    if (!email) {
      return res.status(404).json({ error: 'E-mailul nu a fost găsit.' });
    }

    const newClaimId = release ? null : req.session.userId;

    await dbAsync.run('UPDATE emails SET claimed_by_user_id = ? WHERE id = ?', [newClaimId, id]);

    const user = await dbAsync.get('SELECT display_name FROM users WHERE id = ?', [req.session.userId]);
    const userName = user ? user.display_name : 'Utilizator';

    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      release
        ? `E-mailul "${email.subject}" a fost eliberat din preluare de către ${userName}.`
        : `E-mailul "${email.subject}" a fost preluat spre rezolvare de către ${userName}.`,
      'EMAIL_CLAIM'
    ]);

    res.json({
      success: true,
      claimed_by_user_id: newClaimId,
      claimed_by_name: release ? null : userName
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========================================================
// 6E. DESCARCARE MESAJ IN FORMAT .EML
// ========================================================

app.get('/api/emails/:id/eml', async (req, res) => {
  try {
    const { id } = req.params;
    const email = await dbAsync.get('SELECT * FROM emails WHERE id = ?', [id]);
    if (!email) {
      return res.status(404).send('Mesajul nu a fost găsit.');
    }

    const dateStr = new Date(email.date_received).toUTCString();
    const emlContent = [
      `From: "${email.sender_name || email.sender_email}" <${email.sender_email}>`,
      `To: ${email.recipient}`,
      email.cc ? `Cc: ${email.cc}` : null,
      `Subject: ${email.subject || '(fara subiect)'}`,
      `Date: ${dateStr}`,
      `Message-ID: <${email.message_id || `msg-${email.id}@local`}>`,
      `MIME-Version: 1.0`,
      `Content-Type: text/html; charset=utf-8`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      email.body_html || `<pre>${(email.body_text || '').replace(/</g, '&lt;')}</pre>`
    ].filter(line => line !== null).join('\r\n');

    const safeFilename = ((email.subject || 'mesaj').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'email') + '.eml';
    res.setHeader('Content-Type', 'message/rfc822');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.send(emlContent);
  } catch (err) {
    res.status(500).send('Eroare generare .eml: ' + err.message);
  }
});

// ========================================================
// 6F. GESTIUNE DOSARE PERSONALIZATE & REGULI AUTOMATE
// ========================================================

app.get('/api/user/folders', async (req, res) => {
  try {
    if (!req.session.userId) return res.json({ folders: [], counts: {}, rules: [] });
    const folders = await dbAsync.all('SELECT * FROM user_folders WHERE user_id = ? ORDER BY name ASC', [req.session.userId]);
    const rules = await dbAsync.all('SELECT * FROM folder_rules WHERE user_id = ? ORDER BY id DESC', [req.session.userId]);

    const countRows = await dbAsync.all(
      `SELECT COALESCE(folder, 'INBOX') as folder_name, COUNT(*) as cnt
       FROM emails
       WHERE (user_id = ? OR user_id IS NULL)
       GROUP BY COALESCE(folder, 'INBOX')`,
      [req.session.userId]
    );
    const counts = { INBOX: 0, SENT: 0, DRAFTS: 0, TRASH: 0, SPAM: 0, custom: {} };
    for (const row of countRows) {
      const fn = row.folder_name || 'INBOX';
      const cnt = Number(row.cnt) || 0;
      if (fn === 'INBOX' || fn === 'SENT' || fn === 'DRAFTS' || fn === 'TRASH' || fn === 'SPAM') {
        counts[fn] = cnt;
      } else {
        counts.custom[fn] = cnt;
      }
    }

    res.json({ folders, counts, rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/user/folders', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const { name, color } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ error: 'Numele dosarului este obligatoriu.' });

    const cleanName = name.trim();
    const reserved = ['INBOX', 'SENT', 'DRAFTS', 'TRASH', 'SPAM'];
    if (reserved.includes(cleanName.toUpperCase())) {
      return res.status(400).json({ error: 'Acest nume este rezervat unui dosar de sistem.' });
    }

    const existing = await dbAsync.get(
      'SELECT id FROM user_folders WHERE user_id = ? AND LOWER(name) = LOWER(?)',
      [req.session.userId, cleanName]
    );
    if (existing) {
      return res.status(409).json({ error: `Dosarul "${cleanName}" există deja.` });
    }

    const result = await dbAsync.run(
      'INSERT INTO user_folders (user_id, name, color) VALUES (?, ?, ?)',
      [req.session.userId, cleanName, color || '#3b82f6']
    );
    res.json({ success: true, id: result.id, name: cleanName, color: color || '#3b82f6' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/user/folders/:id', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const folder = await dbAsync.get('SELECT * FROM user_folders WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    if (folder) {
      await dbAsync.run("UPDATE emails SET folder = 'INBOX' WHERE folder = ? AND user_id = ?", [folder.name, req.session.userId]);
      await dbAsync.run('DELETE FROM folder_rules WHERE folder_name = ? AND user_id = ?', [folder.name, req.session.userId]);
      await dbAsync.run('DELETE FROM user_folders WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reguli automate pentru dosare (adrese / domenii -> dosare)
app.get('/api/user/folder-rules', async (req, res) => {
  try {
    if (!req.session.userId) return res.json({ rules: [] });
    const rules = await dbAsync.all('SELECT * FROM folder_rules WHERE user_id = ? ORDER BY id DESC', [req.session.userId]);
    res.json({ rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/user/folder-rules', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const { folder_id, folder_name, match_pattern, match_field, apply_existing } = req.body;
    if (!folder_name || !match_pattern || !match_pattern.trim()) {
      return res.status(400).json({ error: 'Dosarul și adresa/domeniul sunt obligatorii.' });
    }

    const result = await dbAsync.run(
      'INSERT INTO folder_rules (user_id, folder_id, folder_name, match_pattern, match_field) VALUES (?, ?, ?, ?, ?)',
      [req.session.userId, folder_id || null, folder_name.trim(), match_pattern.trim().toLowerCase(), match_field || 'any']
    );

    let movedCount = 0;
    if (apply_existing) {
      movedCount = await applyFolderRulesToExistingEmails(req.session.userId);
    }

    res.json({ success: true, id: result.id, movedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/user/folder-rules/:id', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    await dbAsync.run('DELETE FROM folder_rules WHERE id = ? AND user_id = ?', [req.params.id, req.session.userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/user/folder-rules/apply', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const movedCount = await applyFolderRulesToExistingEmails(req.session.userId);
    res.json({ success: true, movedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mutare e-mail in dosar (folder)
app.put('/api/emails/:id/folder', async (req, res) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Neautentificat' });
    const { folder } = req.body;
    await dbAsync.run('UPDATE emails SET folder = ? WHERE id = ? AND (user_id = ? OR user_id IS NULL)', [
      folder || 'INBOX',
      req.params.id,
      req.session.userId
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/logs', requireAdmin, async (req, res) => {
  try {
    const logs = await dbAsync.all('SELECT * FROM system_logs ORDER BY created_at DESC LIMIT 100');
    res.json({ logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const emailStats = await dbAsync.get('SELECT COUNT(*) as total, SUM(CASE WHEN is_read=0 THEN 1 ELSE 0 END) as unread FROM emails');
    const hierarchyCount = await dbAsync.get('SELECT COUNT(*) as total FROM hierarchy_nodes');
    const usersCount = await dbAsync.get('SELECT COUNT(*) as total FROM users');
    const imapRow = await dbAsync.get('SELECT last_sync, host FROM imap_settings WHERE id = 1');

    res.json({
      totalEmails: emailStats ? emailStats.total : 0,
      unreadEmails: emailStats ? emailStats.unread : 0,
      totalHierarchyNodes: hierarchyCount ? hierarchyCount.total : 0,
      totalUsers: usersCount ? usersCount.total : 0,
      lastSync: imapRow ? imapRow.last_sync : null,
      imapHost: imapRow ? imapRow.host : ''
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Servire frontend React (productie)
const distPath = path.join(__dirname, '..', 'dist');
if (require('fs').existsSync(distPath)) {
  app.use(express.static(distPath));
  // SPA fallback: toate rutele non-API servesc index.html
  app.use((req, res, next) => {
    if (req.method === "GET" && !req.path.startsWith("/api")) {
      return res.sendFile(path.join(distPath, "index.html"));
    }
    next();
  });
  console.log('[STATIC] Servire frontend din:', distPath);
}

app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` Înlocuitor Mail Simplificat (În Construcție) Server   `);
  console.log(` Rulare la adresa: http://localhost:${PORT}             `);
  console.log(`=======================================================`);
});
