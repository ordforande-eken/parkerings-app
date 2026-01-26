import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pool from '../config/database.js';
import { verifyOTPCode } from './otp.js';
import jwt from 'jsonwebtoken';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret_in_production';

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
 * Logga in användare med OTP
 */
export async function loginWithOTP(phone, email, code) {
  // Verifiera OTP
  const verification = await verifyOTPCode(phone, email, code);
  if (!verification.success) {
    return verification;
  }

  // Normalisera telefonnummer
  const normalizedPhone = normalizePhone(phone);

  // Hämta eller skapa användare
  let user;

  if (normalizedPhone) {
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE phone = ?`,
      [normalizedPhone]
    );
    user = users[0];
  } else if (email) {
    const [users] = await pool.execute(
      `SELECT * FROM users WHERE email = ?`,
      [email]
    );
    user = users[0];
  }

  // Om användare inte finns, skapa ny
  if (!user) {
    // Kontrollera om det finns någon superanvändare
    const [superusers] = await pool.execute(
      `SELECT COUNT(*) as count FROM users WHERE is_superuser = TRUE`
    );

    // Första användaren blir superanvändare
    const isSuperuser = superusers[0].count === 0;

    const [result] = await pool.execute(
      `INSERT INTO users (phone, email, is_superuser) VALUES (?, ?, ?)`,
      [normalizedPhone, email, isSuperuser]
    );

    const [newUsers] = await pool.execute(
      `SELECT * FROM users WHERE id = ?`,
      [result.insertId]
    );
    user = newUsers[0];
  }

  // Generera JWT token
  const token = jwt.sign(
    {
      userId: user.id,
      phone: user.phone,
      email: user.email,
      isSuperuser: user.is_superuser,
      isAdmin: false // Kontrollera separat
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  // Kontrollera om användaren är admin
  const [admins] = await pool.execute(
    `SELECT * FROM admins WHERE user_id = ?`,
    [user.id]
  );

  const isAdmin = admins.length > 0;

  return {
    success: true,
    token,
    user: {
      id: user.id,
      phone: user.phone,
      email: user.email,
      display_name: user.display_name,
      isSuperuser: user.is_superuser,
      isAdmin
    }
  };
}

/**
 * Verifiera JWT token
 */
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

/**
 * Hämta användare från token
 */
export async function getUserFromToken(token) {
  const decoded = verifyToken(token);
  if (!decoded) {
    return null;
  }

  const [users] = await pool.execute(
    `SELECT * FROM users WHERE id = ?`,
    [decoded.userId]
  );

  if (users.length === 0) {
    return null;
  }

  const user = users[0];

  // Kontrollera admin-status
  const [admins] = await pool.execute(
    `SELECT * FROM admins WHERE user_id = ?`,
    [user.id]
  );

  return {
    ...user,
    isAdmin: admins.length > 0
  };
}
