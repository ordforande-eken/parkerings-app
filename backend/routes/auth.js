import express from 'express';
import { createAndSendOTP, verifyOTPCode } from '../services/otp.js';
import { loginWithOTP } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';
import pool from '../config/database.js';

const router = express.Router();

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
 * Begär OTP-kod (för inloggning - kräver att användaren finns)
 */
router.post('/otp/request', async (req, res) => {
  try {
    const { phone, email } = req.body;

    if (!phone && !email) {
      return res.status(400).json({ error: 'Telefonnummer eller e-post krävs' });
    }

    // Kontrollera att användaren finns
    let user = null;
    if (phone) {
      const normalizedPhone = normalizePhone(phone);
      const [users] = await pool.execute(
        'SELECT id FROM users WHERE phone = ?',
        [normalizedPhone]
      );
      user = users[0];
    } else if (email) {
      const [users] = await pool.execute(
        'SELECT id FROM users WHERE email = ?',
        [email]
      );
      user = users[0];
    }

    if (!user) {
      return res.status(400).json({
        error: 'Du är inte registrerad. Kontakta administratören.'
      });
    }

    const result = await createAndSendOTP(phone, email);
    
    // I utvecklingsläge, returnera koden om SMS misslyckades
    const isDevelopment = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
    const response = { success: true, expiresAt: result.expiresAt };
    
    if (isDevelopment && result.code) {
      response.code = result.code;
      response.message = 'SMS kunde inte skickas - koden visas i utvecklingsläge';
    }
    
    res.json(response);
  } catch (error) {
    console.error('Error requesting OTP:', error);
    
    // Ge mer specifika felmeddelanden
    let errorMessage = 'Kunde inte skicka OTP-kod';
    let statusCode = 500;
    
    if (error.message.includes('timeout') || error.message.includes('ETIMEDOUT') || error.message.includes('ECONNABORTED')) {
      errorMessage = 'Timeout vid skickande av SMS. Kontrollera nätverksanslutning och försök igen.';
      statusCode = 503; // Service Unavailable
    } else if (error.message.includes('SMS service not configured')) {
      errorMessage = 'SMS-tjänsten är inte konfigurerad. Kontakta administratören.';
      statusCode = 503;
    } else if (error.message) {
      errorMessage = error.message;
    }
    
    res.status(statusCode).json({ error: errorMessage });
  }
});

/**
 * Verifiera OTP och logga in
 */
router.post('/otp/verify', async (req, res) => {
  try {
    const { phone, email, code } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'OTP-kod krävs' });
    }

    if (!phone && !email) {
      return res.status(400).json({ error: 'Telefonnummer eller e-post krävs' });
    }

    const result = await loginWithOTP(phone, email, code);
    
    if (result.success) {
      // Sätt cookie
      res.cookie('token', result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 dagar
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Error verifying OTP:', error);
    res.status(500).json({ error: error.message || 'Kunde inte verifiera OTP-kod' });
  }
});

/**
 * Hämta aktuell användare
 */
router.get('/me', requireAuth, async (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user.id,
      phone: req.user.phone,
      email: req.user.email,
      display_name: req.user.display_name,
      isSuperuser: req.user.is_superuser,
      isAdmin: req.user.isAdmin
    }
  });
});

/**
 * Logga ut
 */
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});

/**
 * Ta bort användarkonto och all data
 */
router.delete('/delete-account', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const userPhone = req.user.phone;

    console.log(`🗑️ Tar bort användare ${userId} (${userPhone})`);

    // 1. Frigör eventuella parkeringsplatser
    const [spots] = await pool.execute(
      `SELECT id, spot_number FROM parking_spots WHERE user_id = ?`,
      [userId]
    );

    for (const spot of spots) {
      await pool.execute(
        `UPDATE parking_spots SET user_id = NULL, status = 'available', assigned_at = NULL WHERE id = ?`,
        [spot.id]
      );
      console.log(`  ✅ Frigjord parkeringsplats ${spot.spot_number}`);
    }

    // 2. Ta bort från köer (med telefonnummer för att vara säker)
    await pool.execute(
      `DELETE FROM queue WHERE user_id = ? OR phone = ? OR phone = ?`,
      [userId, userPhone, String(userPhone)]
    );
    console.log('  ✅ Borttagen från köer');

    // 3. Ta bort admin-status om sådan finns
    await pool.execute(
      `DELETE FROM admins WHERE user_id = ?`,
      [userId]
    );
    console.log('  ✅ Admin-status borttagen');

    // 4. Ta bort OTP-koder
    await pool.execute(
      `DELETE FROM otp_codes WHERE phone = ?`,
      [userPhone]
    );
    console.log('  ✅ OTP-koder borttagna');

    // 5. Ta bort användaren
    await pool.execute(
      `DELETE FROM users WHERE id = ?`,
      [userId]
    );
    console.log('  ✅ Användare borttagen');

    // Rensa cookie
    res.clearCookie('token');

    res.json({ success: true, message: 'Ditt konto och all data har tagits bort' });
  } catch (error) {
    console.error('❌ Error deleting account:', error);
    res.status(500).json({ error: 'Kunde inte ta bort kontot' });
  }
});

export default router;
