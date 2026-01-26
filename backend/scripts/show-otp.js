import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

async function showLatestOTP() {
  let connection;
  
  try {
    console.log('Ansluter till databas...');
    console.log(`Host: ${process.env.DB_HOST}`);
    console.log(`Database: ${process.env.DB_NAME}\n`);
    
    // Anslut till databasen
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '3306'),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      connectTimeout: 30000 // 30 sekunder timeout
    });
    
    console.log('✅ Ansluten till databas!\n');

    console.log('🔍 Hämtar senaste OTP-koder...\n');

    // Hämta senaste 5 OTP-koder som inte är verifierade
    const [otps] = await connection.execute(
      `SELECT id, phone, email, code_hash, created_at, expires_at, attempts, verified
       FROM otp_codes
       WHERE verified = FALSE AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 5`
    );

    if (otps.length === 0) {
      console.log('❌ Inga aktiva OTP-koder hittades.');
      console.log('   Begär en ny kod via inloggningssidan.\n');
      
      // Visa även utgångna koder
      const [expired] = await connection.execute(
        `SELECT id, phone, email, created_at, expires_at, verified
         FROM otp_codes
         ORDER BY created_at DESC
         LIMIT 3`
      );
      
      if (expired.length > 0) {
        console.log('📋 Senaste koder (kan vara utgångna):');
        expired.forEach(otp => {
          const isExpired = new Date(otp.expires_at) < new Date();
          console.log(`   ${isExpired ? '❌' : '✅'} ${otp.phone || otp.email || 'Okänt'} - Skapad: ${new Date(otp.created_at).toLocaleString('sv-SE')} ${isExpired ? '(Utgången)' : ''}`);
        });
      }
      return;
    }

    console.log(`✅ Hittade ${otps.length} aktiv(a) OTP-kod(er):\n`);

    // Försök hitta koden genom brute force (endast för utveckling!)
    // I produktion skulle vi aldrig göra detta
    console.log('⚠️  OBS: OTP-koder är hashade för säkerhet.');
    console.log('   I utvecklingsläge visas koden i backend-loggen när SMS misslyckas.\n');
    
    otps.forEach((otp, index) => {
      console.log(`─────────────────────────────────────────`);
      console.log(`Kod ${index + 1}:`);
      console.log(`   Telefon: ${otp.phone || '-'}`);
      console.log(`   E-post: ${otp.email || '-'}`);
      console.log(`   Skapad: ${new Date(otp.created_at).toLocaleString('sv-SE')}`);
      console.log(`   Giltig till: ${new Date(otp.expires_at).toLocaleString('sv-SE')}`);
      console.log(`   Försök: ${otp.attempts}/5`);
      console.log(`   Hash: ${otp.code_hash.substring(0, 20)}...`);
      console.log('');
    });

    console.log('💡 Tips:');
    console.log('   - Kolla backend-loggen när du begär en kod');
    console.log('   - Om SMS misslyckas i utvecklingsläge visas koden i loggen');
    console.log('   - Koden är 6 siffror och giltig i 10 minuter\n');

  } catch (error) {
    console.error('❌ Fel:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

showLatestOTP();
