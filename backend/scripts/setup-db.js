import mysql from 'mysql2/promise';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot
dotenv.config({ path: join(__dirname, '../../.env') });

async function setupDatabase() {
  console.log('🔧 Sätter upp databas...\n');

  const dbName = process.env.DB_NAME || 'parkeringsapp';

  // Anslut utan specifik databas först för att kunna skapa den
  let connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306'),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD,
    multipleStatements: true
  });

  try {
    // Försök skapa databasen om den inte finns
    console.log(`📦 Försöker skapa databas '${dbName}'...`);
    try {
      await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      console.log(`✅ Databas '${dbName}' finns!\n`);
    } catch (dbError) {
      if (dbError.code === 'ER_DBACCESS_DENIED_ERROR') {
        console.log(`⚠️  Användaren har inte behörighet att skapa databas. Antar att '${dbName}' redan finns.\n`);
      } else {
        throw dbError;
      }
    }

    // Stäng och öppna ny anslutning med specifik databas
    await connection.end();
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '3306'),
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD,
      database: dbName,
      multipleStatements: true
    });

    // Läs schema-filen
    const schemaPath = join(__dirname, '../database/schema.sql');
    const schema = readFileSync(schemaPath, 'utf8');

    console.log('📦 Skapar tabeller...');
    await connection.query(schema);
    console.log('✅ Schema applicerat!\n');

    // Läs seed-filen
    const seedPath = join(__dirname, '../database/seed.sql');
    const seed = readFileSync(seedPath, 'utf8');

    console.log('🌱 Skapar parkeringsplatser...');
    await connection.query(seed);
    console.log('✅ Parkeringsplatser skapade!\n');

    // Verifiera
    const [spots] = await connection.query('SELECT COUNT(*) as count FROM parking_spots');
    console.log(`📊 Antal parkeringsplatser: ${spots[0].count}`);

    const [carports] = await connection.query("SELECT COUNT(*) as count FROM parking_spots WHERE type = 'carport'");
    console.log(`   - Carport: ${carports[0].count}`);

    const [motorvarmare] = await connection.query("SELECT COUNT(*) as count FROM parking_spots WHERE type = 'motorvarmare'");
    console.log(`   - Motorvärmare: ${motorvarmare[0].count}`);

    console.log('\n✅ Databas klar att användas!');
  } catch (error) {
    console.error('❌ Fel:', error.message);
    if (error.code === 'ER_BAD_DB_ERROR') {
      console.log('\n💡 Tips: Databasen måste skapas manuellt av en admin:');
      console.log(`   CREATE DATABASE ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
      console.log(`   GRANT ALL PRIVILEGES ON ${dbName}.* TO '${process.env.DB_USER}'@'%';`);
      console.log('   FLUSH PRIVILEGES;');
    }
    throw error;
  } finally {
    await connection.end();
  }
}

setupDatabase().catch(console.error);
