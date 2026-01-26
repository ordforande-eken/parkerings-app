import express from 'express';
import pool from '../config/database.js';
import { requireAuth, requireAdmin, requireSuperuser } from '../middleware/auth.js';
import { logAudit } from '../services/audit.js';
import { sendOfferToNextInQueue } from '../services/offer.js';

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

    // Kontrollera om användare redan finns
    if (normalizedPhone) {
      const [existing] = await pool.execute(
        `SELECT * FROM users WHERE phone = ?`,
        [normalizedPhone]
      );
      if (existing.length > 0) {
        return res.status(400).json({ error: 'Användare med detta telefonnummer finns redan' });
      }
    }

    if (email) {
      const [existing] = await pool.execute(
        `SELECT * FROM users WHERE email = ?`,
        [email]
      );
      if (existing.length > 0) {
        return res.status(400).json({ error: 'Användare med denna e-post finns redan' });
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

    // Uppdatera
    const updates = [];
    const params = [];

    if (phone !== undefined && phone !== null) {
      // Normalisera telefonnummer
      const normalizedPhone = normalizePhone(phone);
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

export default router;
