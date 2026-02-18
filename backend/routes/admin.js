import express from 'express';
import pool from '../config/database.js';
import { requireAuth, requireAdmin, requireSuperuser } from '../middleware/auth.js';
import { logAudit } from '../services/audit.js';
import { sendOfferToNextInQueue, sendOfferToSpecificPerson, getDefaultTemplate } from '../services/offer.js';

const router = express.Router();

/**
 * Hämta alla användare (admin)
 * Använder befintlig users-tabell och kollar parkering via parking-tabellen
 */
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT u.*, 
       (SELECT COUNT(*) FROM admins a WHERE a.user_id = u.id) > 0 as is_admin,
       (SELECT p.spot_number FROM parking p WHERE CAST(p.phone AS UNSIGNED) = u.phone AND p.phone != 'Ledig' LIMIT 1) as parking_spot,
       (SELECT COUNT(*) + 1 FROM queue q2 WHERE q2.queue_type = 'Carport' AND q2.status = 'active' AND q2.joined_at < (SELECT q3.joined_at FROM queue q3 WHERE q3.phone = u.phone AND q3.queue_type = 'Carport' AND q3.status = 'active' LIMIT 1)) as carport_queue_pos,
       (SELECT COUNT(*) FROM queue q4 WHERE q4.phone = u.phone AND q4.queue_type = 'Carport' AND q4.status = 'active') > 0 as in_carport_queue,
       (SELECT COUNT(*) + 1 FROM queue q5 WHERE q5.queue_type = 'Motorvärmare' AND q5.status = 'active' AND q5.joined_at < (SELECT q6.joined_at FROM queue q6 WHERE q6.phone = u.phone AND q6.queue_type = 'Motorvärmare' AND q6.status = 'active' LIMIT 1)) as motor_queue_pos,
       (SELECT COUNT(*) FROM queue q7 WHERE q7.phone = u.phone AND q7.queue_type = 'Motorvärmare' AND q7.status = 'active') > 0 as in_motor_queue
       FROM users u
       ORDER BY SUBSTRING_INDEX(u.display_name, ' ', -1) ASC, u.display_name ASC`
    );

    res.json({ success: true, users });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Kunde inte hämta användare' });
  }
});

/**
 * Normalisera telefonnummer till internationellt format (46...)
 */
function normalizePhone(phone) {
  if (!phone) return null;
  let cleaned = phone.toString().replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '46' + cleaned.substring(1);
  }
  return cleaned;
}

/**
 * Skapa ny användare (admin)
 */
router.post('/users', requireAdmin, async (req, res) => {
  try {
    const { phone, email, display_name } = req.body;

    if (!phone && !email) {
      return res.status(400).json({ error: 'Telefonnummer eller e-post krävs' });
    }

    // Normalisera telefonnummer
    const normalizedPhone = normalizePhone(phone);

    // Kontrollera om namn redan finns
    if (display_name) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, phone FROM users WHERE display_name = ?`,
        [display_name]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const phone = existingUser.phone ? existingUser.phone.toString() : '';
        const formattedPhone = phone.startsWith('46') ? '0' + phone.substring(2) : phone;
        return res.status(400).json({
          error: `Namnet finns redan (${formattedPhone || 'inget telefonnummer'})`
        });
      }
    }

    // Kontrollera om telefonnummer redan finns
    if (normalizedPhone) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, phone FROM users WHERE phone = ?`,
        [normalizedPhone]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const name = existingUser.display_name || 'Okänt namn';
        return res.status(400).json({
          error: `Telefonnummer finns redan (${name})`
        });
      }
    }

    if (email) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, email FROM users WHERE email = ?`,
        [email]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const name = existingUser.display_name || 'Okänt namn';
        return res.status(400).json({
          error: `E-postadressen finns redan (${name})`
        });
      }
    }

    const [result] = await pool.execute(
      `INSERT INTO users (phone, email, display_name) VALUES (?, ?, ?)`,
      [normalizedPhone, email || null, display_name || null]
    );

    const [newUser] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [result.insertId]
    );

    // Logga ändring
    await logAudit(req.user.id, 'create_user', 'user', result.insertId, null, newUser[0], req);

    res.json({ success: true, user: newUser[0] });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Kunde inte skapa användare' });
  }
});

/**
 * Uppdatera användare (admin)
 */
router.put('/users/:id', requireAdmin, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    const { phone, email, display_name } = req.body;

    // Hämta befintlig användare
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Användare hittades inte' });
    }

    const oldValues = { ...users[0] };

    // Normalisera telefonnummer om det anges
    const normalizedPhone = phone !== undefined && phone !== null ? normalizePhone(phone) : undefined;

    // Kontrollera om namn redan finns hos annan användare
    if (display_name && display_name !== oldValues.display_name) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, phone FROM users WHERE display_name = ? AND id != ?`,
        [display_name, userId]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const existingPhone = existingUser.phone ? existingUser.phone.toString() : '';
        const formattedPhone = existingPhone.startsWith('46') ? '0' + existingPhone.substring(2) : existingPhone;
        return res.status(400).json({
          error: `Namnet finns redan (${formattedPhone || 'inget telefonnummer'})`
        });
      }
    }

    // Kontrollera om telefonnummer redan finns hos annan användare
    if (normalizedPhone && normalizedPhone !== oldValues.phone?.toString()) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, phone FROM users WHERE phone = ? AND id != ?`,
        [normalizedPhone, userId]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const name = existingUser.display_name || 'Okänt namn';
        return res.status(400).json({
          error: `Telefonnummer finns redan (${name})`
        });
      }
    }

    // Kontrollera om e-post redan finns hos annan användare
    if (email && email !== oldValues.email) {
      const [existing] = await pool.execute(
        `SELECT id, display_name, email FROM users WHERE email = ? AND id != ?`,
        [email, userId]
      );
      if (existing.length > 0) {
        const existingUser = existing[0];
        const name = existingUser.display_name || 'Okänt namn';
        return res.status(400).json({
          error: `E-postadressen finns redan (${name})`
        });
      }
    }

    // Uppdatera
    const updates = [];
    const params = [];

    if (normalizedPhone !== undefined) {
      updates.push('phone = ?');
      params.push(normalizedPhone);
    }
    if (email !== undefined) {
      updates.push('email = ?');
      params.push(email || null);
    }
    if (display_name !== undefined) {
      updates.push('display_name = ?');
      params.push(display_name || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Inga uppdateringar angivna' });
    }

    params.push(userId);

    await pool.execute(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    const [updatedUsers] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [userId]
    );

    // Logga ändring
    await logAudit(req.user.id, 'update_user', 'user', userId, oldValues, updatedUsers[0], req);

    res.json({ success: true, user: updatedUsers[0] });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Kunde inte uppdatera användare' });
  }
});

/**
 * Ta bort användare (admin)
 */
router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    // Superanvändare kan inte tas bort
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Användare hittades inte' });
    }

    if (users[0].is_superuser) {
      return res.status(400).json({ error: 'Superanvändare kan inte tas bort' });
    }

    const oldValues = { ...users[0] };

    // Ta bort användare (CASCADE tar hand om relaterade poster)
    await pool.execute(`DELETE FROM users WHERE id = ?`, [userId]);

    // Logga ändring
    await logAudit(req.user.id, 'delete_user', 'user', userId, oldValues, null, req);

    res.json({ success: true, message: 'Användare borttagen' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Kunde inte ta bort användare' });
  }
});

/**
 * Utse administratör (superanvändare)
 */
router.post('/admins', requireSuperuser, async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'Användar-ID krävs' });
    }

    // Kontrollera om användare finns
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Användare hittades inte' });
    }

    // Kontrollera om redan admin
    const [existing] = await pool.execute(
      `SELECT * FROM admins WHERE user_id = ?`,
      [userId]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Användaren är redan administratör' });
    }

    // Skapa admin
    const [result] = await pool.execute(
      `INSERT INTO admins (user_id, granted_by) VALUES (?, ?)`,
      [userId, req.user.id]
    );

    // Logga ändring
    await logAudit(req.user.id, 'grant_admin', 'admin', result.insertId, null, { user_id: userId }, req);

    res.json({ success: true, message: 'Administratör utsedd' });
  } catch (error) {
    console.error('Error granting admin:', error);
    res.status(500).json({ error: 'Kunde inte utse administratör' });
  }
});

/**
 * Ta bort administratör via admin-ID (superanvändare)
 */
router.delete('/admins/:id', requireSuperuser, async (req, res) => {
  try {
    const adminId = parseInt(req.params.id);

    const [admins] = await pool.execute(
      `SELECT * FROM admins WHERE id = ?`,
      [adminId]
    );

    if (admins.length === 0) {
      return res.status(404).json({ error: 'Administratör hittades inte' });
    }

    const oldValues = { ...admins[0] };

    await pool.execute(`DELETE FROM admins WHERE id = ?`, [adminId]);

    // Logga ändring
    await logAudit(req.user.id, 'revoke_admin', 'admin', adminId, oldValues, null, req);

    res.json({ success: true, message: 'Administratörsbehörighet återkallad' });
  } catch (error) {
    console.error('Error revoking admin:', error);
    res.status(500).json({ error: 'Kunde inte ta bort administratör' });
  }
});

/**
 * Ta bort administratör via user-ID (superanvändare)
 */
router.delete('/admins/user/:userId', requireSuperuser, async (req, res) => {
  try {
    const userId = parseInt(req.params.userId);

    const [admins] = await pool.execute(
      `SELECT * FROM admins WHERE user_id = ?`,
      [userId]
    );

    if (admins.length === 0) {
      return res.status(404).json({ error: 'Användaren är inte administratör' });
    }

    const oldValues = { ...admins[0] };

    await pool.execute(`DELETE FROM admins WHERE user_id = ?`, [userId]);

    // Logga ändring
    await logAudit(req.user.id, 'revoke_admin', 'admin', admins[0].id, oldValues, null, req);

    res.json({ success: true, message: 'Administratörsbehörighet återkallad' });
  } catch (error) {
    console.error('Error revoking admin:', error);
    res.status(500).json({ error: 'Kunde inte ta bort administratör' });
  }
});

/**
 * Hämta audit log (admin)
 */
router.get('/audit-log', requireAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '100');
    const offset = parseInt(req.query.offset || '0');

    const [logs] = await pool.execute(
      `SELECT al.*, u.phone, u.email, u.display_name
       FROM audit_log al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [total] = await pool.execute(`SELECT COUNT(*) as count FROM audit_log`);

    res.json({
      success: true,
      logs,
      total: total[0].count,
      limit,
      offset
    });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ error: 'Kunde inte hämta audit log' });
  }
});

/**
 * Skicka erbjudande till nästa i kön (admin)
 */
router.post('/send-offer', requireAdmin, async (req, res) => {
  try {
    const { spotType, spotNumber } = req.body;

    if (!spotType || !spotNumber) {
      return res.status(400).json({ error: 'spotType och spotNumber krävs' });
    }

    const result = await sendOfferToNextInQueue(spotType, spotNumber);

    if (result) {
      await logAudit(req.user.id, 'send_offer', 'queue', result.queueId, null, { 
        phone: result.phone, 
        spotType, 
        spotNumber 
      }, req);

      res.json({ 
        success: true, 
        message: `Erbjudande skickat till ${result.phone}`,
        offerCode: result.offerCode
      });
    } else {
      res.json({ success: false, message: 'Ingen i kön' });
    }
  } catch (error) {
    console.error('Error sending offer:', error);
    res.status(500).json({ error: 'Kunde inte skicka erbjudande' });
  }
});

/**
 * Hämta meddelandemall (admin)
 */
router.get('/message-template', requireAdmin, async (req, res) => {
  try {
    const [templates] = await pool.execute(
      `SELECT * FROM message_templates WHERE template_key = 'parking_offer'`
    );

    if (templates.length === 0) {
      return res.json({
        success: true,
        template: {
          template_key: 'parking_offer',
          template_text: getDefaultTemplate()
        }
      });
    }

    res.json({ success: true, template: templates[0] });
  } catch (error) {
    console.error('Error fetching message template:', error);
    res.status(500).json({ error: 'Kunde inte hämta meddelandemall' });
  }
});

/**
 * Uppdatera meddelandemall (admin)
 */
router.put('/message-template', requireAdmin, async (req, res) => {
  try {
    const { template_text } = req.body;

    console.log('📝 Uppdaterar meddelandemall:', { template_text: template_text?.substring(0, 50) + '...' });

    if (!template_text) {
      return res.status(400).json({ error: 'Mall-text krävs' });
    }

    // Kolla om mall finns
    const [existing] = await pool.execute(
      `SELECT * FROM message_templates WHERE template_key = 'parking_offer'`
    );

    console.log('📋 Befintlig mall:', existing.length > 0 ? 'finns' : 'finns inte');

    if (existing.length === 0) {
      // Skapa ny
      await pool.execute(
        `INSERT INTO message_templates (template_key, template_text, updated_by) VALUES ('parking_offer', ?, ?)`,
        [template_text, req.user.id]
      );
    } else {
      // Uppdatera befintlig
      await pool.execute(
        `UPDATE message_templates SET template_text = ?, updated_by = ? WHERE template_key = 'parking_offer'`,
        [template_text, req.user.id]
      );
    }

    // Logga ändring
    await logAudit(req.user.id, 'update_message_template', 'message_template', null, existing[0] || null, { template_text }, req);

    console.log('✅ Meddelandemall uppdaterad');
    res.json({ success: true, message: 'Meddelandemall uppdaterad' });
  } catch (error) {
    console.error('❌ Error updating message template:', error.message, error.code, error.sqlMessage);
    res.status(500).json({ error: 'Kunde inte uppdatera meddelandemall: ' + (error.sqlMessage || error.message) });
  }
});

/**
 * Skicka manuellt erbjudande till specifik person (admin)
 */
router.post('/send-manual-offer', requireAdmin, async (req, res) => {
  try {
    const { queueId, spotId, customMessage } = req.body;

    if (!queueId || !spotId) {
      return res.status(400).json({ error: 'queueId och spotId krävs' });
    }

    // Hämta köpost
    const [queueEntries] = await pool.execute(
      `SELECT * FROM queue WHERE id = ? AND status = 'active'`,
      [queueId]
    );

    if (queueEntries.length === 0) {
      return res.status(404).json({ error: 'Köpost hittades inte eller är inte aktiv' });
    }

    const queueEntry = queueEntries[0];

    // Kontrollera att inget erbjudande redan skickats
    if (queueEntry.offer_sent_at && !queueEntry.offer_response) {
      return res.status(400).json({ error: 'Personen har redan ett aktivt erbjudande' });
    }

    // Hämta parkeringsplats
    const [spots] = await pool.execute(
      `SELECT * FROM parking WHERE id = ?`,
      [spotId]
    );

    if (spots.length === 0) {
      return res.status(404).json({ error: 'Parkeringsplats hittades inte' });
    }

    const spot = spots[0];

    // Kontrollera att platsen är ledig
    if (spot.phone && spot.phone !== 'Ledig') {
      return res.status(400).json({ error: 'Parkeringsplatsen är inte ledig' });
    }

    // Kontrollera att typerna matchar
    const queueType = queueEntry.queue_type;
    const spotType = spot.p_type;
    if ((queueType === 'Carport' && spotType !== 'Carport') ||
        (queueType === 'Motorvärmare' && spotType !== 'Motorvärmare')) {
      return res.status(400).json({ error: 'Kötyp och parkeringsplatstyp matchar inte' });
    }

    // Skicka erbjudande (inkludera spotId för att kunna gråa ut platsen i UI)
    const result = await sendOfferToSpecificPerson(queueEntry, spot.spot_number, spotType, customMessage || null, spot.id);

    // Logga
    await logAudit(req.user.id, 'send_manual_offer', 'queue', queueEntry.id, null, {
      phone: queueEntry.phone,
      spotId: spot.id,
      spotNumber: spot.spot_number
    }, req);

    res.json({
      success: true,
      message: `Erbjudande skickat till ${queueEntry.phone}`,
      offerCode: result.offerCode
    });
  } catch (error) {
    console.error('Error sending manual offer:', error);
    res.status(500).json({ error: 'Kunde inte skicka erbjudande: ' + (error.message || 'Okänt fel') });
  }
});

/**
 * Manuellt hantera erbjudandesvar (admin)
 */
router.post('/manual-offer-response', requireAdmin, async (req, res) => {
  try {
    const { queueId, response } = req.body;

    if (!queueId || !response) {
      return res.status(400).json({ error: 'queueId och response krävs' });
    }

    if (response !== 'JA' && response !== 'NEJ') {
      return res.status(400).json({ error: 'response måste vara JA eller NEJ' });
    }

    // Hämta köpost
    const [queueEntries] = await pool.execute(
      `SELECT q.*, u.id as user_id, u.display_name
       FROM queue q
       LEFT JOIN users u ON q.phone = u.phone
       WHERE q.id = ? AND q.offer_sent_at IS NOT NULL AND q.offer_response IS NULL`,
      [queueId]
    );

    if (queueEntries.length === 0) {
      return res.status(404).json({ error: 'Inget aktivt erbjudande hittades' });
    }

    const queueEntry = queueEntries[0];

    if (response === 'JA') {
      // Hitta platsen som erbjudandet gäller
      let spotId = queueEntry.offered_spot_id;
      let spot;

      if (spotId) {
        const [spots] = await pool.execute('SELECT * FROM parking WHERE id = ?', [spotId]);
        spot = spots[0];
      }

      // Om ingen specifik plats, hitta en ledig av rätt typ
      if (!spot || (spot.phone && spot.phone !== 'Ledig')) {
        const [availableSpots] = await pool.execute(
          `SELECT * FROM parking WHERE p_type = ? AND (phone = 'Ledig' OR phone IS NULL) LIMIT 1`,
          [queueEntry.queue_type]
        );
        if (availableSpots.length === 0) {
          return res.status(400).json({ error: 'Ingen ledig plats av rätt typ finns' });
        }
        spot = availableSpots[0];
      }

      // Tilldela platsen
      await pool.execute(
        `UPDATE parking SET phone = ?, updated_at = NOW() WHERE id = ?`,
        [queueEntry.phone.toString(), spot.id]
      );

      // Markera erbjudandet som accepterat
      await pool.execute(
        `UPDATE queue SET
         offer_response = 'JA',
         offer_responded_at = NOW(),
         status = 'completed'
         WHERE id = ?`,
        [queueEntry.id]
      );

      // Ta bort från andra köer
      await pool.execute(
        `UPDATE queue SET status = 'cancelled' WHERE phone = ? AND id != ? AND status = 'active'`,
        [queueEntry.phone, queueEntry.id]
      );

      // Logga
      await logAudit(req.user.id, 'manual_accept_offer', 'queue', queueEntry.id, null, {
        phone: queueEntry.phone,
        spot_number: spot.spot_number,
        admin_action: true
      }, req);

      res.json({
        success: true,
        message: `Erbjudande accepterat. Plats ${spot.spot_number} tilldelad till ${queueEntry.display_name || queueEntry.phone}`
      });

    } else {
      // NEJ - neka erbjudandet
      await pool.execute(
        `UPDATE queue SET
         offer_response = 'NEJ',
         offer_responded_at = NOW(),
         offer_sent_at = NULL,
         offer_expires_at = NULL,
         offer_text = NULL,
         offered_spot_id = NULL
         WHERE id = ?`,
        [queueEntry.id]
      );

      // Logga
      await logAudit(req.user.id, 'manual_decline_offer', 'queue', queueEntry.id, null, {
        phone: queueEntry.phone,
        admin_action: true
      }, req);

      res.json({
        success: true,
        message: 'Erbjudande nekat. Personen behåller sin plats i kön.'
      });
    }

  } catch (error) {
    console.error('Error handling manual offer response:', error);
    res.status(500).json({ error: 'Kunde inte hantera erbjudandesvar: ' + (error.message || 'Okänt fel') });
  }
});

/**
 * Hämta besvarade erbjudanden (admin)
 */
router.get('/responded-offers', requireAdmin, async (req, res) => {
  try {
    const [offers] = await pool.execute(
      `SELECT q.*, u.display_name
       FROM queue q
       LEFT JOIN users u ON q.phone = u.phone
       WHERE q.offer_response IS NOT NULL
       ORDER BY q.offer_responded_at DESC
       LIMIT 50`
    );

    res.json({ success: true, offers });
  } catch (error) {
    console.error('Error fetching responded offers:', error);
    res.status(500).json({ error: 'Kunde inte hämta besvarade erbjudanden' });
  }
});

export default router;
