import crypto from 'crypto';
import pool from '../config/database.js';
import { sendSMS } from './sms.js';
import { logAudit } from './audit.js';
import { sendOfferAcceptedEmail } from './email.js';

/**
 * Generera en unik verifieringskod (6 tecken)
 */
function generateOfferCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

/**
 * SMS-mall för erbjudande
 */
function getOfferMessage(spotNumber, spotType, offerCode, expiryDate) {
  const typeText = spotType === 'Carport' ? 'carport' : 'motorvärmarplats';
  
  return `Hej! En ${typeText} (plats ${spotNumber}) erbjuds nu till dig.

Svara JA ${offerCode} för att acceptera.
Svara NEJ ${offerCode} för att tacka nej.

Erbjudandet gäller till ${expiryDate}.

Mvh Parkeringsgruppen`;
}

/**
 * Standardmall för parkeringserbjudande
 */
export function getDefaultTemplate() {
  return `Hej [NAMN]! En [TYP] erbjuds nu till dig.

Lediga platser: [PLIST]

Svara på meddelandet så här:
Ja, p-plats [NUMBER], [KOD] (Ersätt [NUMBER] med ett parkeringplatsnummer från listan ovan)

Svara NEJ [KOD] för att tacka nej.

Erbjudandet gäller till [DATUM].

Mvh Parkeringsgruppen`;
}

/**
 * Skicka erbjudande till en specifik person i kön (manuellt via admin)
 */
export async function sendOfferToSpecificPerson(queueEntry, spotNumber, spotType, customMessage = null, spotId = null) {
  const offerCode = generateOfferCode();
  const expiryDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 2 veckor
  const expiryDateStr = expiryDate.toLocaleDateString('sv-SE');

  // Hämta användarens namn
  const [users] = await pool.execute(
    `SELECT display_name FROM users WHERE phone = ?`,
    [queueEntry.phone]
  );
  const displayName = users.length > 0 && users[0].display_name ? users[0].display_name : 'medlem';

  // Hämta malltext eller använd default
  let templateText = customMessage;
  if (!templateText) {
    const [templates] = await pool.execute(
      `SELECT template_text FROM message_templates WHERE template_key = 'parking_offer'`
    );
    templateText = templates.length > 0 ? templates[0].template_text : getDefaultTemplate();
  }

  // Hämta alla lediga platser av samma typ
  const [freeSpots] = await pool.execute(
    `SELECT spot_number FROM parking
     WHERE p_type = ? AND (phone = 'Ledig' OR phone IS NULL)
     ORDER BY spot_number ASC`,
    [spotType]
  );
  const freeSpotsList = freeSpots.map(s => s.spot_number).join(', ');

  // Ersätt mallvariabler
  const typeText = spotType === 'Carport' ? 'carport' : 'motorvärmarplats';
  const message = templateText
    .replace(/\[NAMN\]/g, displayName)
    .replace(/\[PLATS\]/g, spotNumber.toString())
    .replace(/\[TYP\]/g, typeText)
    .replace(/\[KOD\]/g, offerCode)
    .replace(/\[DATUM\]/g, expiryDateStr)
    .replace(/\[PLIST\]/g, freeSpotsList);

  // Uppdatera köposten med erbjudande
  await pool.execute(
    `UPDATE queue SET
     offer_sent_at = NOW(),
     offer_expires_at = ?,
     offer_text = ?,
     offer_response = NULL,
     offer_responded_at = NULL,
     offered_spot_id = ?
     WHERE id = ?`,
    [expiryDate, offerCode, spotId, queueEntry.id]
  );

  // Skicka SMS
  const phone = '+' + queueEntry.phone.toString();

  try {
    await sendSMS(phone, message);
    console.log(`✅ Manuellt erbjudande skickat till ${phone} med kod ${offerCode}`);

    return {
      queueId: queueEntry.id,
      phone: queueEntry.phone,
      offerCode,
      expiryDate
    };
  } catch (error) {
    console.error('❌ Kunde inte skicka SMS:', error);
    // Återställ erbjudandet om SMS misslyckades
    await pool.execute(
      `UPDATE queue SET offer_sent_at = NULL, offer_expires_at = NULL, offer_text = NULL WHERE id = ?`,
      [queueEntry.id]
    );
    throw error;
  }
}

/**
 * Skicka erbjudande till nästa person i kön
 */
export async function sendOfferToNextInQueue(spotType, spotNumber) {
  // Hämta första personen i kön som inte har ett aktivt erbjudande
  const [queueEntries] = await pool.execute(
    `SELECT q.*, u.display_name
     FROM queue q
     LEFT JOIN users u ON q.phone = u.phone
     WHERE q.queue_type = ? 
     AND q.status = 'active' 
     AND q.offer_sent_at IS NULL
     ORDER BY q.joined_at ASC
     LIMIT 1`,
    [spotType]
  );

  if (queueEntries.length === 0) {
    console.log('Ingen i kön för', spotType);
    return null;
  }

  const queueEntry = queueEntries[0];
  const offerCode = generateOfferCode();
  const expiryDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 2 veckor
  const expiryDateStr = expiryDate.toLocaleDateString('sv-SE');

  // Uppdatera köposten med erbjudande
  await pool.execute(
    `UPDATE queue SET 
     offer_sent_at = NOW(), 
     offer_expires_at = ?,
     offer_text = ?,
     offer_response = NULL,
     offer_responded_at = NULL
     WHERE id = ?`,
    [expiryDate, offerCode, queueEntry.id]
  );

  // Skicka SMS
  const message = getOfferMessage(spotNumber, spotType, offerCode, expiryDateStr);
  const phone = '+' + queueEntry.phone.toString();

  try {
    await sendSMS(phone, message);
    console.log(`✅ Erbjudande skickat till ${phone} med kod ${offerCode}`);
    
    return {
      queueId: queueEntry.id,
      phone: queueEntry.phone,
      offerCode,
      expiryDate
    };
  } catch (error) {
    console.error('❌ Kunde inte skicka SMS:', error);
    // Återställ erbjudandet om SMS misslyckades
    await pool.execute(
      `UPDATE queue SET offer_sent_at = NULL, offer_expires_at = NULL, offer_text = NULL WHERE id = ?`,
      [queueEntry.id]
    );
    throw error;
  }
}

/**
 * Hantera svar på erbjudande
 * Returnerar { success, message, action }
 */
export async function handleOfferResponse(phone, messageText) {
  // Normalisera telefonnummer
  const normalizedPhone = phone.replace(/\D/g, '');

  console.log(`🔍 Behandlar SMS-svar: phone=${phone}, normalized=${normalizedPhone}, message=${messageText}`);

  const trimmed = messageText.trim();
  const upper = trimmed.toUpperCase();

  let response = null;
  let code = null;
  let chosenSpotNumber = null;

  // Försök parsa nytt format: "Ja, p-plats NUMBER, CODE"
  const jaMatch = trimmed.match(/^ja[,\s]+p-plats\s+(\d+)[,\s]+([A-Za-z0-9]+)$/i);
  if (jaMatch) {
    response = 'JA';
    chosenSpotNumber = jaMatch[1];
    code = jaMatch[2].toUpperCase();
  }

  // Försök parsa "NEJ CODE"
  if (!response) {
    const nejMatch = upper.match(/^NEJ\s+([A-Z0-9]+)$/);
    if (nejMatch) {
      response = 'NEJ';
      code = nejMatch[1];
    }
  }

  // Fallback: gammalt format "JA CODE"
  if (!response) {
    const jaOldMatch = upper.match(/^JA\s+([A-Z0-9]+)$/);
    if (jaOldMatch) {
      response = 'JA';
      code = jaOldMatch[1];
    }
  }

  if (!response || !code) {
    console.log(`❌ Ogiltigt format: kunde inte parsa meddelandet`);
    return { success: false, message: 'Ogiltigt format', action: 'ignored' };
  }

  console.log(`📝 Parsad: response=${response}, code=${code}, chosenSpotNumber=${chosenSpotNumber}`);

  // Hitta aktivt erbjudande med matchande kod
  const [queueEntries] = await pool.execute(
    `SELECT q.*, u.id as user_id
     FROM queue q
     LEFT JOIN users u ON q.phone = u.phone
     WHERE q.phone = ?
     AND q.offer_sent_at IS NOT NULL
     AND q.offer_expires_at > NOW()
     AND q.offer_text = ?
     AND q.offer_response IS NULL
     AND q.status = 'active'
     LIMIT 1`,
    [normalizedPhone, code]
  );

  console.log(`🔎 Sökresultat: ${queueEntries.length} träffar för phone=${normalizedPhone}, code=${code}`);

  if (queueEntries.length === 0) {
    // Debug: kolla om det finns någon post med detta telefonnummer
    const [debugEntries] = await pool.execute(
      `SELECT id, phone, offer_text, offer_sent_at, offer_expires_at, offer_response, status
       FROM queue WHERE phone = ? AND offer_sent_at IS NOT NULL`,
      [normalizedPhone]
    );
    console.log(`🔍 Debug - poster med phone=${normalizedPhone}:`, debugEntries);

    return { success: false, message: 'Inget giltigt erbjudande hittades', action: 'ignored' };
  }

  const queueEntry = queueEntries[0];

  if (response === 'JA') {
    return await acceptOffer(queueEntry, chosenSpotNumber);
  } else {
    return await declineOffer(queueEntry);
  }
}

/**
 * Acceptera erbjudande
 */
async function acceptOffer(queueEntry, chosenSpotNumber = null) {
  let spot = null;

  if (chosenSpotNumber) {
    // Försök tilldela den specifika platsen som personen valde
    const [chosenSpots] = await pool.execute(
      `SELECT * FROM parking
       WHERE spot_number = ? AND p_type = ? AND (phone = 'Ledig' OR phone IS NULL)
       LIMIT 1`,
      [chosenSpotNumber, queueEntry.queue_type]
    );

    if (chosenSpots.length > 0) {
      spot = chosenSpots[0];
    } else {
      // Vald plats inte tillgänglig — meddela och avbryt
      const phone = '+' + queueEntry.phone.toString();
      await sendSMS(phone, `Plats ${chosenSpotNumber} är tyvärr inte längre ledig. Svara med ett annat platsnummer från listan, eller NEJ ${queueEntry.offer_text} för att tacka nej.`);
      return { success: false, message: `Plats ${chosenSpotNumber} inte tillgänglig`, action: 'spot_taken' };
    }
  } else {
    // Inget platsnummer valt (gammalt format) — ta första lediga
    const [availableSpots] = await pool.execute(
      `SELECT * FROM parking
       WHERE p_type = ? AND (phone = 'Ledig' OR phone IS NULL)
       ORDER BY spot_number ASC
       LIMIT 1`,
      [queueEntry.queue_type]
    );

    if (availableSpots.length === 0) {
      await pool.execute(
        `UPDATE queue SET offer_response = 'JA_NO_SPOT', offer_responded_at = NOW() WHERE id = ?`,
        [queueEntry.id]
      );
      const phone = '+' + queueEntry.phone.toString();
      await sendSMS(phone, 'Tyvärr har platsen redan tilldelats någon annan. Du behåller din plats i kön.');
      return { success: false, message: 'Ingen plats ledig', action: 'no_spot' };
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

  // Hämta användarens namn
  const [users] = await pool.execute(
    `SELECT display_name FROM users WHERE phone = ?`,
    [queueEntry.phone]
  );
  const renterName = users.length > 0 ? users[0].display_name : null;

  // Logga
  await logAudit(queueEntry.user_id, 'accept_offer', 'parking', spot.id, null, { 
    phone: queueEntry.phone, 
    spot_number: spot.spot_number 
  });

  // Skicka bekräftelse via SMS
  const phone = '+' + queueEntry.phone.toString();
  const typeText = queueEntry.queue_type === 'Carport' ? 'carport' : 'motorvärmarplats';
  await sendSMS(phone, `Grattis! Du har nu tilldelats ${typeText} ${spot.spot_number}. Välkommen!`);

  // Skicka e-post till info.sodranorrland@hsb.se
  await sendOfferAcceptedEmail(spot.spot_number, renterName, queueEntry.offer_expires_at);

  return { 
    success: true, 
    message: 'Erbjudande accepterat', 
    action: 'accepted',
    spotNumber: spot.spot_number
  };
}

/**
 * Tacka nej till erbjudande
 */
async function declineOffer(queueEntry) {
  // Markera som nekad
  await pool.execute(
    `UPDATE queue SET 
     offer_response = 'NEJ', 
     offer_responded_at = NOW(),
     offer_sent_at = NULL,
     offer_expires_at = NULL,
     offer_text = NULL
     WHERE id = ?`,
    [queueEntry.id]
  );

  // Logga
  await logAudit(queueEntry.user_id, 'decline_offer', 'queue', queueEntry.id, null, { 
    phone: queueEntry.phone 
  });

  // Skicka bekräftelse
  const phone = '+' + queueEntry.phone.toString();
  await sendSMS(phone, 'Du har tackat nej till erbjudandet. Du behåller din plats i kön.');

  // Skicka erbjudande till nästa person
  // (Görs separat för att inte blockera svaret)
  setTimeout(async () => {
    try {
      // Hitta vilken plats som var erbjuden
      const [spots] = await pool.execute(
        `SELECT * FROM parking WHERE p_type = ? AND (phone = 'Ledig' OR phone IS NULL) LIMIT 1`,
        [queueEntry.queue_type]
      );
      if (spots.length > 0) {
        await sendOfferToNextInQueue(queueEntry.queue_type, spots[0].spot_number);
      }
    } catch (error) {
      console.error('Kunde inte skicka nästa erbjudande:', error);
    }
  }, 1000);

  return { success: true, message: 'Erbjudande nekat', action: 'declined' };
}

/**
 * Kontrollera och hantera utgångna erbjudanden
 */
export async function processExpiredOffers() {
  const [expiredOffers] = await pool.execute(
    `SELECT q.*, u.id as user_id
     FROM queue q
     LEFT JOIN users u ON q.phone = u.phone
     WHERE q.offer_sent_at IS NOT NULL
     AND q.offer_expires_at < NOW()
     AND q.offer_response IS NULL
     AND q.status = 'active'`
  );

  for (const offer of expiredOffers) {
    console.log(`Erbjudande utgånget för ${offer.phone}`);
    
    // Markera som utgånget
    await pool.execute(
      `UPDATE queue SET 
       offer_response = 'EXPIRED',
       offer_responded_at = NOW(),
       offer_sent_at = NULL,
       offer_expires_at = NULL,
       offer_text = NULL
       WHERE id = ?`,
      [offer.id]
    );

    // Logga
    await logAudit(offer.user_id, 'offer_expired', 'queue', offer.id, null, { phone: offer.phone });

    // Skicka nästa erbjudande
    try {
      const [spots] = await pool.execute(
        `SELECT * FROM parking WHERE p_type = ? AND (phone = 'Ledig' OR phone IS NULL) LIMIT 1`,
        [offer.queue_type]
      );
      if (spots.length > 0) {
        await sendOfferToNextInQueue(offer.queue_type, spots[0].spot_number);
      }
    } catch (error) {
      console.error('Kunde inte skicka nästa erbjudande:', error);
    }
  }

  return expiredOffers.length;
}
