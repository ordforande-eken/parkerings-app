import axios from 'axios';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

const ELKS_USERNAME = process.env.ELKS_USERNAME;
const ELKS_PASSWORD = process.env.ELKS_PASSWORD;
const ELKS_FROM_NUMBER = process.env.ELKS_FROM || process.env.ELKS_FROM_NUMBER || 'PARKERING';

/**
 * Skicka SMS via 46elks
 */
export async function sendSMS(to, message) {
  if (!ELKS_USERNAME || !ELKS_PASSWORD) {
    console.error('❌ 46elks credentials not configured');
    throw new Error('SMS service not configured');
  }

  if (!process.env.SMS_ENABLED || process.env.SMS_ENABLED !== 'true') {
    console.log('📱 SMS inaktiverad - skulle skicka till:', to);
    return {
      success: true,
      id: 'disabled',
      message: 'SMS disabled'
    };
  }

  // Retry-logik: försök 2 gånger med ökad timeout
  let lastError = null;
  const timeouts = [15000, 20000]; // 15 sekunder första försöket, 20 sekunder andra
  
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      console.log(`📱 Försöker skicka SMS till ${to}... (försök ${attempt + 1}/2)`);
      
      const response = await axios.post(
        'https://api.46elks.com/a1/sms',
        new URLSearchParams({
          from: ELKS_FROM_NUMBER,
          to: to,
          message: message
        }),
        {
          auth: {
            username: ELKS_USERNAME,
            password: ELKS_PASSWORD
          },
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          timeout: timeouts[attempt],
          validateStatus: (status) => status < 500 // Acceptera status < 500
        }
      );

      console.log(`✅ SMS skickat till ${to}, ID: ${response.data.id}`);
      
      return {
        success: true,
        id: response.data.id,
        message: 'SMS sent successfully'
      };
    } catch (error) {
      lastError = error;
      
      // Om det inte är timeout, kasta fel direkt
      if (error.code !== 'ETIMEDOUT' && error.code !== 'ECONNABORTED' && error.code !== 'ECONNRESET') {
        break;
      }
      
      // Om det är sista försöket, kasta fel
      if (attempt === 1) {
        break;
      }
      
      console.warn(`⚠️  Timeout vid försök ${attempt + 1}, försöker igen...`);
      // Vänta lite innan retry
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  // Hantera fel
  if (lastError.code === 'ETIMEDOUT' || lastError.code === 'ECONNABORTED' || lastError.code === 'ECONNRESET') {
    console.error(`❌ Timeout vid skickande av SMS till ${to} efter 2 försök`);
    console.error('Möjliga orsaker:');
    console.error('  - Långsam nätverksanslutning');
    console.error('  - Brandvägg blockerar anslutningen');
    console.error('  - 46elks API är långsam eller nere');
    throw new Error('Timeout vid skickande av SMS. Kontrollera nätverksanslutning.');
  } else if (lastError.response) {
    // Server svarade med fel status
    console.error('❌ 46elks API fel:', lastError.response.status, lastError.response.data);
    throw new Error(`46elks API fel: ${lastError.response.status} - ${JSON.stringify(lastError.response.data)}`);
  } else if (lastError.request) {
    // Request gjordes men inget svar
    console.error('❌ Ingen respons från 46elks API');
    console.error('Kontrollera nätverksanslutning');
    throw new Error('Ingen respons från 46elks API. Kontrollera nätverksanslutning.');
  } else {
    console.error('❌ Fel vid skickande av SMS:', lastError.message);
    throw new Error(`Kunde inte skicka SMS: ${lastError.message}`);
  }
}

/**
 * Skicka OTP-kod via SMS
 */
export async function sendOTP(phone, code) {
  const message = `Din inloggningskod är: ${code}\n\nKoden är giltig i 10 minuter.`;
  return await sendSMS(phone, message);
}

/**
 * Skicka erbjudande om parkeringsplats
 */
export async function sendParkingOffer(phone, spotNumber, spotType, expiryDate) {
  const typeText = spotType === 'carport' ? 'carport' : 'motorvärmare';
  const message = `Hej! En ${typeText}-plats (plats ${spotNumber}) är nu ledig och erbjuds till dig.\n\nDu har 2 veckor på dig att acceptera erbjudandet genom att svara JA på detta meddelande.\n\nErbjudandet gäller till: ${expiryDate}\n\nSvara JA för att acceptera eller NEJ för att avböja.`;
  return await sendSMS(phone, message);
}

/**
 * Skicka bekräftelse när plats accepterats
 */
export async function sendParkingConfirmation(phone, spotNumber, spotType) {
  const typeText = spotType === 'carport' ? 'carport' : 'motorvärmare';
  const message = `Bekräftat! Du har nu accepterat ${typeText}-plats ${spotNumber}. Välkommen!`;
  return await sendSMS(phone, message);
}
