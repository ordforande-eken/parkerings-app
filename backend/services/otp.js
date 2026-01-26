import bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pool from '../config/database.js';
import { sendOTP } from './sms.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const SALT_ROUNDS = 10;

/**
 * Normalisera telefonnummer till internationellt format (46...)
 * Accepterar: 0706102529, +46706102529, 46706102529, 070-610 25 29
 */
function normalizePhone(phone) {
  if (!phone) return null;
  // Ta bort allt utom siffror
  let cleaned = phone.toString().replace(/\D/g, '');
  // Om det börjar med 0, ersätt med 46 (Sverige)
  if (cleaned.startsWith('0')) {
    cleaned = '46' + cleaned.substring(1);
  }
  return cleaned;
}

/**
 * Generera 6-siffrig OTP-kod
 */
export function generateOTP() {
  const min = Math.pow(10, OTP_LENGTH - 1);
  const max = Math.pow(10, OTP_LENGTH) - 1;
  return randomInt(min, max + 1).toString();
}

/**
 * Hasha OTP-kod
 */
export async function hashOTP(code) {
  return bcrypt.hash(code, SALT_ROUNDS);
}

/**
 * Verifiera OTP-kod
 */
export async function verifyOTP(code, hash) {
  return bcrypt.compare(code, hash);
}

/**
 * Skapa och skicka OTP-kod
 */
export async function createAndSendOTP(phone, email = null) {
  const normalizedPhone = normalizePhone(phone);
  
  // Kontrollera rate limit (max 3 OTP per 15 minuter)
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
  const [recentOTPs] = await pool.execute(
    `SELECT COUNT(*) as count FROM otp_codes 
     WHERE (phone = ? OR email = ?) AND created_at > ?`,
    [normalizedPhone, email, fifteenMinutesAgo]
  );

  if (recentOTPs[0].count >= 3) {
    throw new Error('För många OTP-förfrågningar. Försök igen om 15 minuter.');
  }

  // Generera OTP
  const code = generateOTP();
  const codeHash = await hashOTP(code);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Spara i databas
  const [result] = await pool.execute(
    `INSERT INTO otp_codes (phone, email, code_hash, expires_at, attempts, verified)
     VALUES (?, ?, ?, ?, 0, FALSE)`,
    [normalizedPhone, email, codeHash, expiresAt]
  );

  // Skicka SMS om telefonnummer finns
  if (normalizedPhone) {
    try {
      // Formatera till internationellt format för SMS
      const smsPhone = '+' + normalizedPhone;
      await sendOTP(smsPhone, code);
      console.log(`✅ OTP-kod skickad till ${smsPhone}`);
    } catch (error) {
      console.error('❌ Error sending OTP SMS:', error.message);
      
      // I utvecklingsläge, visa koden i loggen som fallback
      const isDevelopment = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';
      if (isDevelopment) {
        console.log('');
        console.log('═══════════════════════════════════════════════════════');
        console.log('⚠️  SMS KUNDE INTE SKICKAS - UTVEKLINGSLÄGE');
        console.log('═══════════════════════════════════════════════════════');
        console.log(`📱 Telefonnummer: ${smsPhone}`);
        console.log(`🔑 OTP-kod: ${code}`);
        console.log(`⏰ Giltig till: ${expiresAt.toLocaleString('sv-SE')}`);
        console.log('═══════════════════════════════════════════════════════');
        console.log('');
        // I utvecklingsläge, låt det gå igenom ändå
        return {
          id: result.insertId,
          expiresAt,
          code: code // Returnera koden i utvecklingsläge
        };
      }
      
      // I produktion, kasta fel
      throw new Error(`Kunde inte skicka SMS: ${error.message}. Kontakta administratören för att få din kod.`);
    }
  }

  // TODO: Skicka e-post om e-postadress finns

  return {
    id: result.insertId,
    expiresAt
  };
}

/**
 * Verifiera OTP-kod
 */
export async function verifyOTPCode(phone, email, code) {
  const normalizedPhone = normalizePhone(phone);
  
  // Hämta senaste overifierade OTP
  const [otps] = await pool.execute(
    `SELECT * FROM otp_codes 
     WHERE (phone = ? OR email = ?) AND verified = FALSE
     ORDER BY created_at DESC LIMIT 1`,
    [normalizedPhone, email]
  );

  if (otps.length === 0) {
    return { success: false, error: 'Ingen giltig kod hittades. Begär en ny kod.' };
  }

  const otp = otps[0];

  // Kontrollera om koden har gått ut
  if (new Date(otp.expires_at) < new Date()) {
    return { success: false, error: 'Koden har gått ut. Begär en ny kod.' };
  }

  // Kontrollera max försök
  if (otp.attempts >= MAX_ATTEMPTS) {
    return { success: false, error: 'För många försök. Begär en ny kod.' };
  }

  // Öka antal försök
  await pool.execute(
    `UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`,
    [otp.id]
  );

  // Verifiera koden
  const isValid = await verifyOTP(code, otp.code_hash);

  if (!isValid) {
    const attemptsLeft = MAX_ATTEMPTS - (otp.attempts + 1);
    return {
      success: false,
      error: `Felaktig kod. Du har ${attemptsLeft} försök kvar.`
    };
  }

  // Markera som verifierad
  await pool.execute(
    `UPDATE otp_codes SET verified = TRUE WHERE id = ?`,
    [otp.id]
  );

  return { success: true };
}

/**
 * Rensa utgångna OTP-koder
 */
export async function cleanupExpiredOTPs() {
  const result = await pool.execute(
    `DELETE FROM otp_codes WHERE expires_at < NOW() OR verified = TRUE`
  );
  console.log(`🧹 Cleaned up ${result[0].affectedRows} expired OTP codes`);
}
