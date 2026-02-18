import express from 'express';
import pool from '../config/database.js';
import { requireAuth, requireSuperuser } from '../middleware/auth.js';
import { logAudit } from '../services/audit.js';

const router = express.Router();

/**
 * Ställa sig i kö
 * Använder befintlig queue-tabell med phone och queue_type
 */
router.post('/join', requireAuth, async (req, res) => {
  try {
    const { spotType } = req.body;

    // Konvertera till rätt format (Carport/Motorvärmare)
    const queueType = spotType === 'carport' || spotType === 'Carport' ? 'Carport' : 'Motorvärmare';

    // Kontrollera om användaren redan har en plats
    const [existingSpots] = await pool.execute(
      `SELECT * FROM parking WHERE phone = ? AND phone != 'Ledig'`,
      [req.user.phone.toString()]
    );

    if (existingSpots.length > 0) {
      return res.status(400).json({ error: 'Du har redan en parkeringsplats' });
    }

    // Kontrollera om användaren redan står i kön
    const [existingQueue] = await pool.execute(
      `SELECT * FROM queue WHERE phone = ? AND queue_type = ? AND status = 'active'`,
      [req.user.phone.toString(), queueType]
    );

    if (existingQueue.length > 0) {
      return res.status(400).json({ error: 'Du står redan i kön för denna typ' });
    }

    // Lägg till i kön
    const [result] = await pool.execute(
      `INSERT INTO queue (phone, queue_type, status, joined_at, user_id) VALUES (?, ?, 'active', NOW(), ?)`,
      [req.user.phone.toString(), queueType, req.user.id]
    );

    // Logga ändring
    await logAudit(req.user.id, 'join_queue', 'queue', result.insertId, null, { queue_type: queueType }, req);

    res.json({ success: true, message: 'Du har ställt dig i kön' });
  } catch (error) {
    console.error('Error joining queue:', error.message, error.code, error.sqlMessage);
    res.status(500).json({ error: 'Kunde inte ställa dig i kön: ' + (error.sqlMessage || error.message) });
  }
});

/**
 * Lämna kön
 */
router.post('/leave', requireAuth, async (req, res) => {
  try {
    const { queueId } = req.body;

    console.log(`🚪 Lämna kö: queueId=${queueId}, user.phone=${req.user.phone}`);

    if (!queueId) {
      return res.status(400).json({ error: 'Kö-ID krävs' });
    }

    // Hämta köpost (hantera både number och string format för phone)
    const userPhone = req.user.phone;
    const [queueEntries] = await pool.execute(
      `SELECT * FROM queue WHERE id = ? AND (phone = ? OR phone = ?)`,
      [queueId, userPhone, userPhone.toString()]
    );

    if (queueEntries.length === 0) {
      return res.status(404).json({ error: 'Köpost hittades inte' });
    }

    const queueEntry = queueEntries[0];

    // Om ett erbjudande har skickats, avbryt det också
    if (queueEntry.offer_sent_at && !queueEntry.offer_response) {
      await pool.execute(
        `UPDATE queue SET
         status = 'cancelled',
         offer_response = 'CANCELLED',
         offer_responded_at = NOW(),
         offered_spot_id = NULL
         WHERE id = ?`,
        [queueId]
      );
    } else {
      // Markera som inaktiv
      await pool.execute(`UPDATE queue SET status = 'cancelled' WHERE id = ?`, [queueId]);
    }

    // Logga ändring
    await logAudit(req.user.id, 'leave_queue', 'queue', queueId, queueEntry, { status: 'cancelled' }, req);

    res.json({ success: true, message: 'Du har lämnat kön' });
  } catch (error) {
    console.error('Error leaving queue:', error);
    res.status(500).json({ error: 'Kunde inte lämna kön' });
  }
});

/**
 * Hämta användarens köposition
 */
router.get('/my-position', requireAuth, async (req, res) => {
  try {
    // Prova både med och utan toString för att hantera olika lagrade format
    const userPhone = req.user.phone;
    const [queueEntries] = await pool.execute(
      `SELECT q.*,
       q.queue_type as spot_type,
       (SELECT COUNT(*) FROM queue q2
        WHERE q2.queue_type = q.queue_type
        AND q2.joined_at < q.joined_at
        AND q2.status = 'active') + 1 as position_in_queue,
       (SELECT COUNT(*) FROM parking p WHERE p.p_type = q.queue_type) as total_spots
       FROM queue q
       WHERE (q.phone = ? OR q.phone = ?) AND q.status = 'active'
       ORDER BY q.queue_type, q.joined_at`,
      [userPhone, userPhone.toString()]
    );

    // Lägg till uppskattad väntetid (anta genomsnittlig omsättning på 12 månader per plats)
    const AVERAGE_TURNOVER_MONTHS = 12;
    const entriesWithEstimate = queueEntries.map(entry => {
      const totalSpots = entry.total_spots || 1;
      // Uppskattning: position / antal platser * genomsnittlig omsättningstid
      const estimatedMonths = Math.ceil((entry.position_in_queue / totalSpots) * AVERAGE_TURNOVER_MONTHS);
      return {
        ...entry,
        estimated_wait_months: estimatedMonths
      };
    });

    res.json({ success: true, queueEntries: entriesWithEstimate });
  } catch (error) {
    console.error('Error fetching queue position:', error);
    res.status(500).json({ error: 'Kunde inte hämta köposition' });
  }
});

/**
 * Hämta köposter för specifik parkeringstyp (admin)
 * Sorterad efter joined_at (FIFO)
 */
router.get('/by-type/:type', requireAuth, async (req, res) => {
  try {
    if (!req.user.isAdmin && !req.user.is_superuser) {
      return res.status(403).json({ error: 'Kräver admin-behörighet' });
    }

    const { type } = req.params;

    // Konvertera till rätt format
    const queueType = type === 'carport' || type === 'Carport' ? 'Carport' : 'Motorvärmare';

    const [queueEntries] = await pool.execute(
      `SELECT q.*,
       q.queue_type as spot_type,
       u.display_name,
       u.email,
       (SELECT COUNT(*) FROM queue q2
        WHERE q2.queue_type = q.queue_type
        AND q2.joined_at < q.joined_at
        AND q2.status = 'active') + 1 as position_in_queue
       FROM queue q
       LEFT JOIN users u ON q.phone = u.phone
       WHERE q.queue_type = ? AND q.status = 'active'
       ORDER BY q.joined_at ASC`,
      [queueType]
    );

    res.json({ success: true, queueEntries });
  } catch (error) {
    console.error('Error fetching queue by type:', error);
    res.status(500).json({ error: 'Kunde inte hämta kö' });
  }
});

/**
 * Hämta alla i kön (admin)
 * Kopplar ihop queue med users via telefonnummer
 */
router.get('/all', requireAuth, async (req, res) => {
  try {
    if (!req.user.isAdmin && !req.user.is_superuser) {
      return res.status(403).json({ error: 'Kräver admin-behörighet' });
    }

    const [queueEntries] = await pool.execute(
      `SELECT q.*, 
       q.queue_type as spot_type,
       u.display_name,
       u.email
       FROM queue q
       LEFT JOIN users u ON q.phone = u.phone
       WHERE q.status = 'active'
       ORDER BY q.queue_type, q.joined_at`
    );

    res.json({ success: true, queueEntries });
  } catch (error) {
    console.error('Error fetching queue:', error);
    res.status(500).json({ error: 'Kunde inte hämta kö' });
  }
});

/**
 * Uppdatera köpost (superuser)
 */
router.put('/:id', requireSuperuser, async (req, res) => {
  try {
    const { id } = req.params;
    const { queue_type, joined_at } = req.body;

    // Hämta befintlig post
    const [existing] = await pool.execute(
      `SELECT * FROM queue WHERE id = ?`,
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Köpost hittades inte' });
    }

    const oldValues = existing[0];

    // Uppdatera
    await pool.execute(
      `UPDATE queue SET queue_type = ?, joined_at = ? WHERE id = ?`,
      [queue_type, joined_at, id]
    );

    // Logga ändring
    await logAudit(req.user.id, 'update_queue', 'queue', id, oldValues, { queue_type, joined_at }, req);

    res.json({ success: true, message: 'Köpost uppdaterad' });
  } catch (error) {
    console.error('Error updating queue entry:', error);
    res.status(500).json({ error: 'Kunde inte uppdatera köpost' });
  }
});

/**
 * Ta bort köpost (superuser)
 */
router.delete('/:id', requireSuperuser, async (req, res) => {
  try {
    const { id } = req.params;

    // Hämta befintlig post
    const [existing] = await pool.execute(
      `SELECT * FROM queue WHERE id = ?`,
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Köpost hittades inte' });
    }

    const oldValues = existing[0];

    // Markera som borttagen
    await pool.execute(
      `UPDATE queue SET status = 'removed' WHERE id = ?`,
      [id]
    );

    // Logga ändring
    await logAudit(req.user.id, 'remove_queue', 'queue', id, oldValues, { status: 'removed' }, req);

    res.json({ success: true, message: 'Köpost borttagen' });
  } catch (error) {
    console.error('Error removing queue entry:', error);
    res.status(500).json({ error: 'Kunde inte ta bort köpost' });
  }
});

export default router;
