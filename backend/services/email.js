import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

// E-postadress för notifikationer
const NOTIFICATION_EMAIL = 'info.sodranorrland@hsb.se';

/**
 * Skapa e-posttransport
 */
function createTransport() {
  // Om SMTP-konfiguration finns, använd den
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true', // true för 465, false för andra portar
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      }
    });
  }

  // Om SMTP inte är konfigurerad, returnera null
  return null;
}

/**
 * Skicka e-post om att parkeringsplats tilldelats
 */
export async function sendParkingAssignedEmail(spotNumber, renterName) {
  if (!process.env.EMAIL_ENABLED || process.env.EMAIL_ENABLED !== 'true') {
    console.log('📧 E-post inaktiverad - skulle skicka: Parkeringsplats tilldelad');
    return;
  }

  const transport = createTransport();
  if (!transport) {
    console.warn('⚠️  SMTP inte konfigurerad - e-post skickas inte');
    return;
  }

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@eken-alno.se',
      to: NOTIFICATION_EMAIL,
      subject: `Parkeringsplats ${spotNumber} tilldelad - Eken Parkering`,
      text: `Parkeringsplats ${spotNumber} har tilldelats till ${renterName || 'okänt namn'}.

Detta är en automatisk notifikation från Eken Parkering systemet.`,
      html: `
        <h2>Parkeringsplats tilldelad</h2>
        <p><strong>Parkeringsplatsnummer:</strong> ${spotNumber}</p>
        <p><strong>Hyrestagare:</strong> ${renterName || 'Okänt namn'}</p>
        <p><em>Detta är en automatisk notifikation från Eken Parkering systemet.</em></p>
      `
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`✅ E-post skickad till ${NOTIFICATION_EMAIL}:`, info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Kunde inte skicka e-post:', error);
    // Kasta inte fel - e-post är inte kritiskt
    return null;
  }
}

/**
 * Skicka e-post om att parkeringsplats sägts upp
 */
export async function sendParkingReleasedEmail(spotNumber, renterName) {
  if (!process.env.EMAIL_ENABLED || process.env.EMAIL_ENABLED !== 'true') {
    console.log('📧 E-post inaktiverad - skulle skicka: Parkeringsplats uppsagd');
    return;
  }

  const transport = createTransport();
  if (!transport) {
    console.warn('⚠️  SMTP inte konfigurerad - e-post skickas inte');
    return;
  }

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@eken-alno.se',
      to: NOTIFICATION_EMAIL,
      subject: `Parkeringsplats ${spotNumber} uppsagd - Eken Parkering`,
      text: `Parkeringsplats ${spotNumber} har sägts upp av ${renterName || 'okänt namn'}.

Detta är en automatisk notifikation från Eken Parkering systemet.`,
      html: `
        <h2>Parkeringsplats uppsagd</h2>
        <p><strong>Parkeringsplatsnummer:</strong> ${spotNumber}</p>
        <p><strong>Hyrestagare:</strong> ${renterName || 'Okänt namn'}</p>
        <p><em>Detta är en automatisk notifikation från Eken Parkering systemet.</em></p>
      `
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`✅ E-post skickad till ${NOTIFICATION_EMAIL}:`, info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Kunde inte skicka e-post:', error);
    // Kasta inte fel - e-post är inte kritiskt
    return null;
  }
}
