const { dbAsync } = require('./db');

/**
 * Extrage liste de adrese { email, name } din obiecte mailparser/envelope sau stringuri "Nume <email@domain>"
 */
function extractAddressesFromInput(input) {
  const results = [];
  if (!input) return results;

  if (Array.isArray(input)) {
    for (const item of input) {
      if (!item) continue;
      if (typeof item === 'string') {
        results.push(...extractAddressesFromInput(item));
      } else if (item.address) {
        results.push({
          email: String(item.address).trim().toLowerCase(),
          name: (item.name || '').trim()
        });
      } else if (Array.isArray(item.value)) {
        results.push(...extractAddressesFromInput(item.value));
      }
    }
    return results;
  }

  if (typeof input === 'object') {
    if (Array.isArray(input.value)) {
      return extractAddressesFromInput(input.value);
    }
    if (input.address) {
      return [{
        email: String(input.address).trim().toLowerCase(),
        name: (input.name || '').trim()
      }];
    }
    if (input.text) {
      return extractAddressesFromInput(input.text);
    }
    return results;
  }

  // String: poate contine multiple adrese separate prin virgula sau punct si virgula
  const str = String(input);
  const parts = str.split(/[,;]+/);
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    // Forma: "Nume Prenume <email@domain.com>"
    const angleMatch = trimmed.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/);
    if (angleMatch) {
      const cleanName = angleMatch[1].replace(/^["']|["']$/g, '').trim();
      const email = angleMatch[2].trim().toLowerCase();
      results.push({ email, name: cleanName });
      continue;
    }

    // Forma simpla: email@domain.com
    const simpleMatch = trimmed.match(/([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/);
    if (simpleMatch) {
      results.push({ email: simpleMatch[1].trim().toLowerCase(), name: '' });
    }
  }

  return results;
}

/**
 * Adauga automat adresele (From, To, CC) in Address Book-ul utilizatorului fara duplicate
 */
async function harvestContactsToAddressBook(addresses, userId) {
  if (!Array.isArray(addresses) || addresses.length === 0) return 0;

  // Deduplicare in memorie
  const uniqueMap = new Map();
  for (const item of addresses) {
    if (!item || !item.email) continue;
    const email = String(item.email).trim().toLowerCase();
    if (!email || !email.includes('@')) continue;

    const existing = uniqueMap.get(email);
    const candidateName = (item.name || '').trim();
    if (!existing || (!existing.name && candidateName)) {
      uniqueMap.set(email, { email, name: candidateName });
    }
  }

  let addedCount = 0;
  for (const { email, name } of uniqueMap.values()) {
    try {
      const existingRow = userId
        ? await dbAsync.get(
            'SELECT id, name FROM contacts WHERE LOWER(email) = ? AND (user_id = ? OR is_global = 1)',
            [email, userId]
          )
        : await dbAsync.get(
            'SELECT id, name FROM contacts WHERE LOWER(email) = ? AND (user_id IS NULL OR is_global = 1)',
            [email]
          );

      if (!existingRow) {
        const displayName = name || email.split('@')[0];
        await dbAsync.run(
          `INSERT INTO contacts (name, email, phone, company, notes, group_name, is_global, source, user_id)
           VALUES (?, ?, '', '', 'Adăugat automat din corespondență', 'Auto-colectate', 0, 'auto', ?)`,
          [displayName, email, userId || null]
        );
        addedCount++;
      } else if (name && (!existingRow.name || existingRow.name === email.split('@')[0] || existingRow.name === email)) {
        // Imbunatatim numele daca era doar prefixul de email
        await dbAsync.run('UPDATE contacts SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [name, existingRow.id]);
      }
    } catch (err) {
      console.warn('[AddressBook Auto-Harvest Warning]:', err.message);
    }
  }

  return addedCount;
}

/**
 * Evalueaza regulile de dosare ale utilizatorului pentru un mesaj si returneaza numele dosarului destinatie
 */
async function resolveFolderByRules({ userId, senderEmail = '', recipient = '', cc = '', subject = '' }) {
  if (!userId) return 'INBOX';

  try {
    const rules = await dbAsync.all(
      'SELECT * FROM folder_rules WHERE user_id = ? ORDER BY id ASC',
      [userId]
    );
    if (!rules || rules.length === 0) return 'INBOX';

    const sLow = String(senderEmail || '').toLowerCase();
    const rLow = String(recipient || '').toLowerCase();
    const cLow = String(cc || '').toLowerCase();
    const subjLow = String(subject || '').toLowerCase();

    for (const rule of rules) {
      const pattern = String(rule.match_pattern || '').trim().toLowerCase();
      if (!pattern) continue;

      const field = rule.match_field || 'any';
      let matched = false;

      if (field === 'sender') {
        matched = sLow.includes(pattern);
      } else if (field === 'recipient') {
        matched = rLow.includes(pattern) || cLow.includes(pattern);
      } else if (field === 'subject') {
        matched = subjLow.includes(pattern);
      } else {
        matched = sLow.includes(pattern) || rLow.includes(pattern) || cLow.includes(pattern) || subjLow.includes(pattern);
      }

      if (matched && rule.folder_name) {
        return rule.folder_name;
      }
    }
  } catch (err) {
    console.warn('[Folder Rules Warning]:', err.message);
  }

  return 'INBOX';
}

/**
 * Aplica regulile de dosare pe email-urile existente ale utilizatorului (care nu sunt in TRASH / DRAFTS)
 */
async function applyFolderRulesToExistingEmails(userId) {
  if (!userId) return 0;
  const rules = await dbAsync.all('SELECT * FROM folder_rules WHERE user_id = ? ORDER BY id ASC', [userId]);
  if (!rules || rules.length === 0) return 0;

  const emails = await dbAsync.all(
    `SELECT id, folder, sender_email, recipient, cc, subject FROM emails WHERE user_id = ? AND (folder IS NULL OR folder NOT IN ('TRASH', 'DRAFTS', 'SPAM'))`,
    [userId]
  );

  let movedCount = 0;
  for (const em of emails) {
    const targetFolder = await resolveFolderByRules({
      userId,
      senderEmail: em.sender_email,
      recipient: em.recipient,
      cc: em.cc,
      subject: em.subject
    });
    if (targetFolder !== 'INBOX' && em.folder !== targetFolder) {
      await dbAsync.run('UPDATE emails SET folder = ? WHERE id = ?', [targetFolder, em.id]);
      movedCount++;
    }
  }
  return movedCount;
}

module.exports = {
  extractAddressesFromInput,
  harvestContactsToAddressBook,
  resolveFolderByRules,
  applyFolderRulesToExistingEmails
};
