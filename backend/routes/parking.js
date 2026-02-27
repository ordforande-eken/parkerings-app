import express from 'express';
import pool from '../config/database.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { logAudit } from '../services/audit.js';
import { sendOfferToNextInQueue } from '../services/offer.js';
import { sendParkingReleasedEmail } from '../services/email.js';

const router = express.Router();

/**
 * Hämta alla parkeringsplatser
 * Använder befintlig parking-tabell med phone-kolumn för koppling till users
 */
router.get('/spots', requireAuth, async (req, res) => {
  try {
    const [spots] = await pool.execute(
      `SELECT 
        p.id,
        p.spot_number,
        p.p_type as type,
        CASE WHEN p.phone = 'Ledig' OR p.phone IS NULL THEN 'available' ELSE 'occupied' END as status,
        p.phone as renter_phone,
        u.id as user_id,
        u.display_name,
        u.email
       FROM parking p
       LEFT JOIN users u ON CAST(p.phone AS UNSIGNED) = u.phone
       ORDER BY p.spot_number`
    );

    res.json({ success: true, spots });
  } catch (error) {
    console.error('Error fetching parking spots:', error);
    res.status(500).json({ error: 'Kunde inte hämta parkeringsplatser' });
  }
});

/**
 * Hämta lediga platser
 */
router.get('/spots/available', requireAuth, async (req, res) => {
  try {
    const { type } = req.query;

    let query = `SELECT p.*, p.p_type as type FROM parking p WHERE p.phone = 'Ledig' OR p.phone IS NULL`;
    const params = [];

    if (type) {
      query += ` AND p.p_type = ?`;
      params.push(type);
    }

    query += ` ORDER BY p.spot_number`;

    const [spots] = await pool.execute(query, params);
    res.json({ success: true, spots });
  } catch (error) {
    console.error('Error fetching available spots:', error);
    res.status(500).json({ error: 'Kunde inte hämta lediga platser' });
  }
});

/**
 * Tilldela parkeringsplats till användare (admin)
 */
router.post('/spots/:id/assign', requireAdmin, async (req, res) => {
  try {
    const spotId = parseInt(req.params.id);
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'Användar-ID krävs' });
    }

    // Hämta plats
    const [spots] = await pool.execute(
      `SELECT * FROM parking WHERE id = ?`,
      [spotId]
    );

    if (spots.length === 0) {
      return res.status(404).json({ error: 'Parkeringsplats hittades inte' });
    }

    const spot = spots[0];

    if (spot.phone && spot.phone !== 'Ledig') {
      return res.status(400).json({ error: 'Platsen är redan upptagen' });
    }

    // Hämta användare
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Användare hittades inte' });
    }

    const user = users[0];
    const oldValues = { ...spot };

    // Tilldela plats
    await pool.execute(
      `UPDATE parking SET phone = ?, updated_at = NOW() WHERE id = ?`,
      [user.phone.toString(), spotId]
    );

    const newValues = { ...spot, phone: user.phone.toString() };

    // Logga ändring
    await logAudit(req.user.id, 'assign_parking_spot', 'parking', spotId, oldValues, newValues, req);

    // Ta bort användaren från kön om de står i kö för samma typ
    const [removedEntries] = await pool.execute(
      `UPDATE queue SET status = 'completed', offer_responded_at = NOW()
       WHERE phone = ? AND queue_type = ? AND status = 'active'`,
      [user.phone.toString(), spot.p_type]
    );

    if (removedEntries.affectedRows > 0) {
      console.log(`✅ Tog bort ${removedEntries.affectedRows} köpost(er) för ${user.phone} (${spot.p_type}) efter manuell tilldelning`);
      await logAudit(req.user.id, 'remove_from_queue_after_assign', 'queue', null, null, {
        phone: user.phone.toString(),
        queue_type: spot.p_type,
        removed_count: removedEntries.affectedRows,
        spot_id: spotId
      }, req);
    }

    res.json({ success: true, message: 'Parkeringsplats tilldelad' });
  } catch (error) {
    console.error('Error assigning parking spot:', error);
    res.status(500).json({ error: 'Kunde inte tilldela parkeringsplats' });
  }
});

/**
 * Frigör parkeringsplats (admin eller användare själv)
 */
router.post('/spots/:id/release', requireAuth, async (req, res) => {
  try {
    const spotId = parseInt(req.params.id);

    // Hämta plats med användare
    const [spots] = await pool.execute(
      `SELECT p.*, u.id as user_id, u.display_name
       FROM parking p 
       LEFT JOIN users u ON CAST(p.phone AS UNSIGNED) = u.phone
       WHERE p.id = ?`,
      [spotId]
    );

    if (spots.length === 0) {
      return res.status(404).json({ error: 'Parkeringsplats hittades inte' });
    }

    const spot = spots[0];
    const renterName = spot.display_name || null;

    // Kontrollera behörighet (admin eller användare själv)
    if (!req.user.isAdmin && !req.user.is_superuser && spot.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Du har inte behörighet att frigöra denna plats' });
    }

    const oldValues = { ...spot };

    // Frigör plats
    await pool.execute(
      `UPDATE parking SET phone = 'Ledig', updated_at = NOW() WHERE id = ?`,
      [spotId]
    );

    const newValues = { ...spot, phone: 'Ledig' };

    // Logga ändring
    await logAudit(req.user.id, 'release_parking_spot', 'parking', spotId, oldValues, newValues, req);

    // Skicka e-post till info.sodranorrland@hsb.se
    await sendParkingReleasedEmail(spot.spot_number, renterName, spot.phone);

    // Automatisk inbjudan avstängd - hanteras manuellt via admin-vy
    // try {
    //   await sendOfferToNextInQueue(spot.p_type, spot.spot_number);
    // } catch (error) {
    //   console.error('Error sending offer to next in queue:', error);
    // }

    res.json({ success: true, message: 'Parkeringsplats frigjord' });
  } catch (error) {
    console.error('Error releasing parking spot:', error);
    res.status(500).json({ error: 'Kunde inte frigöra parkeringsplats' });
  }
});

export default router;
