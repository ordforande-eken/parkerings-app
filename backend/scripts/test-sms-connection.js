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
const ELKS_FROM = process.env.ELKS_FROM || 'PARKERING';

console.log('🔍 Testar anslutning till 46elks API...\n');
console.log('Konfiguration:');
console.log('  Username:', ELKS_USERNAME ? '✅ Satt' : '❌ Saknas');
console.log('  Password:', ELKS_PASSWORD ? '✅ Satt' : '❌ Saknas');
console.log('  From:', ELKS_FROM);
console.log('');

// Test 1: Grundläggande anslutning
console.log('Test 1: Grundläggande anslutning till API...');
try {
  const response = await axios.get('https://api.46elks.com/a1/sms', {
    auth: {
      username: ELKS_USERNAME,
      password: ELKS_PASSWORD
    },
    timeout: 10000,
    validateStatus: () => true // Acceptera alla statuskoder
  });
  console.log('✅ Anslutning fungerar! Status:', response.status);
} catch (error) {
  if (error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED') {
    console.log('❌ Timeout - API svarar inte inom 10 sekunder');
    console.log('   Detta kan bero på:');
    console.log('   - Nätverksproblem');
    console.log('   - Brandvägg blockerar anslutningen');
    console.log('   - 46elks API är nere');
  } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
    console.log('❌ Kan inte nå API-servern');
    console.log('   Kontrollera DNS och nätverksanslutning');
  } else {
    console.log('❌ Fel:', error.message);
  }
}

console.log('');

// Test 2: Skicka test-SMS (om telefonnummer anges)
const testPhone = process.argv[2];
if (testPhone) {
  console.log(`Test 2: Försöker skicka test-SMS till ${testPhone}...`);
  try {
    const response = await axios.post(
      'https://api.46elks.com/a1/sms',
      new URLSearchParams({
        from: ELKS_FROM,
        to: testPhone,
        message: 'Testmeddelande från Eken Parkering system'
      }),
      {
        auth: {
          username: ELKS_USERNAME,
          password: ELKS_PASSWORD
        },
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        timeout: 15000
      }
    );
    console.log('✅ SMS skickat! ID:', response.data.id);
  } catch (error) {
    if (error.response) {
      console.log('❌ API fel:', error.response.status, error.response.data);
    } else if (error.code === 'ETIMEDOUT') {
      console.log('❌ Timeout vid skickande av SMS');
    } else {
      console.log('❌ Fel:', error.message);
    }
  }
} else {
  console.log('Test 2: Hoppas över (ange telefonnummer som argument för att testa SMS)');
  console.log('   Exempel: node test-sms-connection.js +46701234567');
}

console.log('\n💡 Tips:');
console.log('   - Kontrollera att brandväggen tillåter utgående HTTPS till api.46elks.com');
console.log('   - Verifiera att ELKS_USERNAME och ELKS_PASSWORD är korrekta');
console.log('   - Testa från en annan nätverksmiljö om problemet kvarstår');
