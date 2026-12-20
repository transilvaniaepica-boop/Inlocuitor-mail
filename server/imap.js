const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { dbAsync } = require('./db');
const {
  extractAddressesFromInput,
  harvestContactsToAddressBook,
  resolveFolderByRules
} = require('./mailHelpers');
const { sendEmailWithLinks } = require('./smtp');

const uploadsDir = path.join(process.env.DATA_DIR || path.join(require("os").homedir(), ".inlocuitor_mail_simplificat"), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

async function testImapConnection(settings) {
  const host = settings.host || settings.imap_host;
  const port = parseInt(settings.port || settings.imap_port) || 993;
  const user = settings.username || settings.imap_user;
  const pass = settings.password || settings.imap_pass;
  const tls = (settings.tls !== undefined ? settings.tls !== 0 : (settings.imap_tls !== undefined ? settings.imap_tls !== 0 : true));

  if (!host || !user || !pass) {
    throw new Error('Gazda, utilizatorul și parola IMAP sunt obligatorii.');
  }

  const client = new ImapFlow({
    host: host,
    port: port,
    secure: tls,
    auth: { user: user, pass: pass },
    logger: false,
    connectionTimeout: 10000,
    greetingTimeout: 10000
  });
  client.on('error', (err) => { console.warn('[IMAP Test Client Error Handled]:', err.message); });

  const startTime = Date.now();
  await client.connect();
  const mailboxes = await client.list();
  const latencyMs = Date.now() - startTime;
  await client.logout();

  return {
    success: true,
    latencyMs,
    mailboxCount: mailboxes.length,
    mailboxes: mailboxes.map(m => m.path)
  };
}

async function deleteFromImap(settings, uid) {
  const host = settings.host || settings.imap_host;
  const port = parseInt(settings.port || settings.imap_port) || 993;
  const user = settings.username || settings.imap_user;
  const pass = settings.password || settings.imap_pass;
  const tls = (settings.tls !== undefined ? settings.tls !== 0 : (settings.imap_tls !== undefined ? settings.imap_tls !== 0 : true));

  if (!host || !user || !pass) {
    throw new Error('Setările IMAP nu sunt configurate.');
  }

  const client = new ImapFlow({
    host: host,
    port: port,
    secure: tls,
    auth: { user: user, pass: pass },
    logger: false,
    connectionTimeout: 15000
  });
  client.on('error', (err) => { console.warn('[IMAP Delete Client Error]:', err.message); });

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      // Mark message as \Deleted and expunge
      await client.messageDelete(uid, { uid: true });
      console.log(`[IMAP] Mesajul UID ${uid} a fost șters din INBOX pe server.`);
    } finally {
      lock.release();
    }
    await client.logout();
    return { success: true };
  } catch (err) {
    console.error('[IMAP] Eroare la ștergerea mesajului din server:', err);
    return { success: false, error: err.message };
  }
}

async function syncImap(settings, specificUser = null) {
  const host = (specificUser && specificUser.imap_host) ? specificUser.imap_host : (settings.host || settings.imap_host);
  const port = parseInt((specificUser && specificUser.imap_port) ? specificUser.imap_port : (settings.port || settings.imap_port || 993));
  const tls = (specificUser && specificUser.imap_tls !== undefined) 
    ? (specificUser.imap_tls !== 0) 
    : ((settings.tls !== undefined ? settings.tls !== 0 : (settings.imap_tls !== undefined ? settings.imap_tls !== 0 : true)));

  // Daca utilizatorul are casuta IMAP proprie configurata
  const user = (specificUser && specificUser.imap_user) ? specificUser.imap_user : (settings.username || settings.imap_user);
  const pass = (specificUser && specificUser.imap_pass) ? specificUser.imap_pass : (settings.password || settings.imap_pass);

  if (!host || !user || !pass) {
    return { success: false, message: 'Setările IMAP nu sunt configurate complet.' };
  }

  const client = new ImapFlow({
    host: host,
    port: port,
    secure: tls,
    auth: { user: user, pass: pass },
    logger: false,
    connectionTimeout: 15000
  });
  client.on('error', (err) => { console.warn('[IMAP Sync Client Error Handled]:', err.message); });

  let newCount = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');

    try {
      const mailbox = client.mailbox;
      const totalMessages = mailbox.exists || 0;
      if (totalMessages === 0) {
        return { success: true, count: 0, message: 'Căsuța poștală INBOX este goală.' };
      }

      // Prelucram ultimele 30 mesaje
      const fetchRange = `${Math.max(1, totalMessages - 29)}:*`;
      const messages = client.fetch(fetchRange, {
        envelope: true,
        source: true,
        uid: true,
        flags: true
      });

      for await (const msg of messages) {
        try {
          const envelope = msg.envelope;
          const messageId = envelope.messageId || `gen-${msg.uid}-${Date.now()}@local`;

          // Verificam daca emailul exista deja PENTRU ACEST UTILIZATOR
          const userId = specificUser ? specificUser.id : null;
          const existing = await dbAsync.get(
            userId !== null
              ? 'SELECT id FROM emails WHERE (message_id = ? OR (uid = ? AND uid IS NOT NULL)) AND user_id = ?'
              : 'SELECT id FROM emails WHERE (message_id = ? OR (uid = ? AND uid IS NOT NULL)) AND user_id IS NULL',
            userId !== null ? [messageId, msg.uid || 0, userId] : [messageId, msg.uid || 0]
          );
          if (existing) continue;

          // Verificam daca mesajul a fost sters anterior de utilizator
          const wasDeleted = await dbAsync.get(
            userId !== null
              ? 'SELECT id FROM deleted_emails WHERE (message_id = ? OR (uid = ? AND uid IS NOT NULL)) AND user_id = ?'
              : 'SELECT id FROM deleted_emails WHERE (message_id = ? OR (uid = ? AND uid IS NOT NULL)) AND user_id IS NULL',
            userId !== null ? [messageId, msg.uid || 0, userId] : [messageId, msg.uid || 0]
          );
          if (wasDeleted) continue;

          // Parsare continut complet MIME
          const parsed = await simpleParser(msg.source);

          const senderName = envelope.from && envelope.from[0] ? (envelope.from[0].name || envelope.from[0].address) : 'Necunoscut';
          const senderEmail = envelope.from && envelope.from[0] ? envelope.from[0].address : 'unknown@domain.com';
          const recipient = (envelope.to && envelope.to.length > 0)
            ? envelope.to.map(t => t.address).filter(Boolean).join(', ')
            : user;
          const ccList = (parsed.cc && parsed.cc.value)
            ? parsed.cc.value.map(c => c.address).filter(Boolean).join(', ')
            : ((envelope.cc && envelope.cc.length > 0) ? envelope.cc.map(c => c.address).filter(Boolean).join(', ') : '');
          const subject = envelope.subject || '(Fără subiect)';
          const bodyText = parsed.text || '';
          const bodyHtml = parsed.html || '';
          const dateReceived = envelope.date ? new Date(envelope.date).toISOString() : new Date().toISOString();

          // Adaugam automat in Address Book toate adresele (Expeditor, Destinatari, CC)
          const harvestedAddresses = [
            ...extractAddressesFromInput(parsed.from || envelope.from),
            ...extractAddressesFromInput(parsed.to || envelope.to),
            ...extractAddressesFromInput(parsed.cc || envelope.cc)
          ];
          await harvestContactsToAddressBook(harvestedAddresses, userId);

          // Determinam dosarul destinatie conform regulilor automate de filtrare
          const targetFolder = await resolveFolderByRules({
            userId,
            senderEmail,
            recipient,
            cc: ccList,
            subject
          });

          // Parsare si salvare atasamente fizice pe disc
          const attachments = [];
          if (parsed.attachments && Array.isArray(parsed.attachments)) {
            for (const att of parsed.attachments) {
              const filename = att.filename || 'atasament.bin';
              const size = att.size || (att.content ? att.content.length : 0);
              let downloadToken = null;

              if (att.content && Buffer.isBuffer(att.content)) {
                try {
                  const ext = path.extname(filename);
                  const uniqueName = crypto.randomUUID() + ext;
                  const filePath = path.join(uploadsDir, uniqueName);
                  fs.writeFileSync(filePath, att.content);

                  downloadToken = crypto.randomBytes(24).toString('hex');
                  await dbAsync.run(`
                    INSERT INTO uploaded_documents 
                      (download_token, original_filename, stored_filename, file_size, mime_type, uploader_user_id)
                    VALUES (?, ?, ?, ?, ?, ?)
                  `, [
                    downloadToken,
                    filename,
                    uniqueName,
                    size,
                    att.contentType || 'application/octet-stream',
                    userId
                  ]);
                } catch (saveErr) {
                  console.error('[IMAP] Eroare la salvarea atasamentului:', saveErr);
                }
              }

              attachments.push({
                filename: filename,
                contentType: att.contentType,
                size: size,
                download_token: downloadToken
              });
            }
          }

          await dbAsync.run(`
            INSERT INTO emails 
              (message_id, uid, folder, sender_name, sender_email, recipient, cc, subject, body_text, body_html, date_received, attachments_json, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `, [
            messageId,
            msg.uid,
            targetFolder,
            senderName,
            senderEmail,
            recipient,
            ccList,
            subject,
            bodyText,
            bodyHtml,
            dateReceived,
            JSON.stringify(attachments),
            userId
          ]);

          // Procesare Out of Office (Raspuns Automat & Redirecționare Automată)
          if (specificUser && specificUser.ooo_enabled && targetFolder !== 'SPAM' && targetFolder !== 'TRASH') {
            try {
              const todayStr = new Date().toISOString().slice(0, 10);
              const startOk = !specificUser.ooo_start_date || todayStr >= specificUser.ooo_start_date;
              const endOk = !specificUser.ooo_end_date || todayStr <= specificUser.ooo_end_date;

              const cleanSender = String(senderEmail || '').toLowerCase();
              const isAutomatedSender = !cleanSender ||
                cleanSender.includes('noreply') ||
                cleanSender.includes('no-reply') ||
                cleanSender.includes('mailer-daemon') ||
                cleanSender.includes('postmaster') ||
                cleanSender === String(specificUser.email || '').toLowerCase() ||
                cleanSender === String(specificUser.imap_user || '').toLowerCase();

              if (startOk && endOk && !isAutomatedSender) {
                const globalMailSettings = await dbAsync.get('SELECT * FROM imap_settings WHERE id = 1') || {};

                // 1. Raspuns automat (maxim o data la 24h per expeditor)
                if (specificUser.ooo_message && specificUser.ooo_message.trim() !== '') {
                  const recentReply = await dbAsync.get(
                    `SELECT id FROM ooo_replies_sent 
                     WHERE user_id = ? AND LOWER(recipient_email) = ? 
                     AND sent_at >= datetime('now', '-1 day')`,
                    [specificUser.id, cleanSender]
                  );

                  if (!recentReply) {
                    const replySubject = specificUser.ooo_subject && specificUser.ooo_subject.trim()
                      ? `${specificUser.ooo_subject.trim()} (Re: ${subject})`
                      : `Răspuns automat: ${subject}`;

                    await sendEmailWithLinks({
                      settings: globalMailSettings,
                      user: specificUser,
                      to: senderEmail,
                      subject: replySubject,
                      bodyText: specificUser.ooo_message
                    });

                    await dbAsync.run(
                      'INSERT INTO ooo_replies_sent (user_id, recipient_email) VALUES (?, ?)',
                      [specificUser.id, cleanSender]
                    );
                  }
                }

                // 2. Redirecționare automată (Auto-Forward)
                if (specificUser.ooo_forward_to && specificUser.ooo_forward_to.trim() !== '') {
                  const fwdText = `---------- Mesaj redirecționat automat (Out of Office) ----------\nDe la: ${senderName} <${senderEmail}>\nSubiect: ${subject}\nData: ${dateReceived}\n\n${bodyText}`;
                  await sendEmailWithLinks({
                    settings: globalMailSettings,
                    user: specificUser,
                    to: specificUser.ooo_forward_to.trim(),
                    subject: `Fwd (Out of Office): ${subject}`,
                    bodyText: fwdText,
                    bodyHtml: bodyHtml ? `<p><em>Redirecționat automat (Out of Office) de la ${senderName} &lt;${senderEmail}&gt;:</em></p><hr>${bodyHtml}` : undefined
                  });
                }
              }
            } catch (oooErr) {
              console.warn('[OOO Automation Error]:', oooErr.message);
            }
          }

          newCount++;
        } catch (msgErr) {
          console.error('[IMAP] Eroare la procesarea unui mesaj:', msgErr);
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();

    // Actualizam last_sync in setari
    await dbAsync.run('UPDATE imap_settings SET last_sync = CURRENT_TIMESTAMP WHERE id = 1');
    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'INFO',
      `Sincronizare IMAP finalizată cu succes. ${newCount} e-mailuri noi descărcate.`,
      'IMAP_SYNC'
    ]);

    return { success: true, count: newCount };
  } catch (err) {
    console.error('[IMAP] Eroare conexiune:', err);
    await dbAsync.run('INSERT INTO system_logs (level, message, source) VALUES (?, ?, ?)', [
      'ERROR',
      `Eroare sincronizare IMAP: ${err.message}`,
      'IMAP_SYNC'
    ]);
    return { success: false, error: err.message };
  }
}

module.exports = {
  testImapConnection,
  deleteFromImap,
  syncImap
};
