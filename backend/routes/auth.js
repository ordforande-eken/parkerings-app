import express from 'express';
import { createAndSendOTP, verifyOTPCode } from '../services/otp.js';
import { loginWithOTP } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

/**
 * Begär OTP-kod
 */
router.post('/otp/request', async (req, res) => {
  try {
    const { phone, email } = req.body;

    if (!phone && !email) {
      return res.status(400).json({ error: 'Telefonnummer eller e-post krävs' });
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

export default router;
