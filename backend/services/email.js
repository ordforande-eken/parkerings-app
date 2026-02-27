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
      },
      tls: {
        rejectUnauthorized: false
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
 * Skicka e-post när ett erbjudande accepteras via SMS
 */
export async function sendOfferAcceptedEmail(spotNumber, renterName, startDate) {
  if (!process.env.EMAIL_ENABLED || process.env.EMAIL_ENABLED !== 'true') {
    console.log('📧 E-post inaktiverad - skulle skicka: Erbjudande accepterat');
    return;
  }

  const transport = createTransport();
  if (!transport) {
    console.warn('⚠️  SMTP inte konfigurerad - e-post skickas inte');
    return;
  }

  // Formatera datum till svensk format
  const formattedDate = startDate instanceof Date
    ? startDate.toLocaleDateString('sv-SE')
    : new Date(startDate).toLocaleDateString('sv-SE');

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@eken-alno.se',
      to: NOTIFICATION_EMAIL,
      subject: 'Ny parkeringsuthyrning - registreringsuppgifter',
      text: `Plats ${spotNumber}
Namn: ${renterName || 'Okänt namn'}
Första kontraktsdag: ${new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toLocaleDateString('sv-SE')}

mvh
Styrelsen Eken Alnö`
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`✅ E-post (erbjudande accepterat) skickad till ${NOTIFICATION_EMAIL}:`, info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Kunde inte skicka e-post:', error);
    return null;
  }
}

/**
 * Skicka e-post om att parkeringsplats sägts upp
 */
export async function sendParkingReleasedEmail(spotNumber, renterName, phone) {
  if (!process.env.EMAIL_ENABLED || process.env.EMAIL_ENABLED !== 'true') {
    console.log('📧 E-post inaktiverad - skulle skicka: Uppsägning av parkeringsplats');
    return;
  }

  const transport = createTransport();
  if (!transport) {
    console.warn('⚠️  SMTP inte konfigurerad - e-post skickas inte');
    return;
  }

  const name = renterName || 'Okänt namn';
  const formattedPhone = phone ? (phone.startsWith('46') ? '0' + phone.substring(2) : phone) : '-';

  // Slutdatum = sista dagen i innevarande månad
  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const slutdatum = lastDayOfMonth.toLocaleDateString('sv-SE');

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@eken-alno.se',
      to: NOTIFICATION_EMAIL,
      subject: 'Uppsägning plats',
      text: `Hej HSB!
Uppsägning av parkeringsplats.

Namn: ${name}
Telefon: ${formattedPhone}
Parkeringsplats: ${spotNumber}

Slutdatum: ${slutdatum}

Med vänlig hälsning,
Styrelsen Eken-Alnö`
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`✅ E-post (uppsägning) skickad till ${NOTIFICATION_EMAIL}:`, info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Kunde inte skicka e-post:', error);
    return null;
  }
}

/**
 * Skicka e-post till admins om ny registrering som väntar på godkännande
 */
export async function sendNewRegistrationEmail(displayName, phone, email) {
  if (!process.env.EMAIL_ENABLED || process.env.EMAIL_ENABLED !== 'true') {
    console.log('📧 E-post inaktiverad - skulle skicka: Ny registrering väntar på godkännande');
    return;
  }

  const transport = createTransport();
  if (!transport) {
    console.warn('⚠️  SMTP inte konfigurerad - e-post skickas inte');
    return;
  }

  // Formatera telefonnummer för visning
  const formattedPhone = phone ? (phone.startsWith('46') ? '0' + phone.substring(2) : phone) : 'Ej angivet';

  try {
    const mailOptions = {
      from: process.env.EMAIL_FROM || 'noreply@eken-alno.se',
      to: NOTIFICATION_EMAIL,
      subject: 'Ny registrering väntar på godkännande - Eken Parkering',
      text: `En ny hyrestagare har registrerat sig och väntar på godkännande.

Namn: ${displayName}
Telefon: ${formattedPhone}
E-post: ${email || 'Ej angivet'}

mvh
Eken Parkering`
    };

    const info = await transport.sendMail(mailOptions);
    console.log(`✅ E-post (ny registrering) skickad till ${NOTIFICATION_EMAIL}:`, info.messageId);
    return info;
  } catch (error) {
    console.error('❌ Kunde inte skicka e-post:', error);
    return null;
  }
}
