# Database Scripts

Script för att exportera och importera databasen.

## Export Database

Exporterar databasen med både struktur (CREATE statements) och all data.

```bash
./scripts/export-database.sh
```

Backup-filen sparas i `backups/` mappen med format:
- `parkeringbrf_backup_YYYYMMDD_HHMMSS.sql.gz`

### Funktioner

- ✅ Exporterar både struktur och data
- ✅ Inkluderar stored procedures, triggers och events
- ✅ Komprimerar automatiskt (gzip)
- ✅ Använder `--single-transaction` för konsistent backup
- ✅ Läser databasuppgifter från `.env`

## Import Database

Importerar en backup-fil till databasen.

```bash
./scripts/import-database.sh backups/parkeringbrf_backup_20240125_120000.sql.gz
```

Eller om filen inte är komprimerad:

```bash
./scripts/import-database.sh backups/parkeringbrf_backup_20240125_120000.sql
```

### Varning

⚠️ **Viktigt**: Importen skriver över all befintlig data i databasen!

## Automatisk Backup

För att schemalägga automatiska backups, använd cron:

```bash
# Redigera crontab
crontab -e

# Lägg till för daglig backup kl 02:00
0 2 * * * /sökväg/till/parkerings-app/scripts/export-database.sh

# Eller veckovis backup
0 2 * * 0 /sökväg/till/parkerings-app/scripts/export-database.sh
```

## Backup Retention

För att automatiskt ta bort gamla backups, lägg till i cron:

```bash
# Ta bort backups äldre än 30 dagar
0 3 * * * find /sökväg/till/parkerings-app/backups -name "*.sql.gz" -mtime +30 -delete
```

## Felsökning

### "mysqldump: command not found"

Installera MySQL client:

```bash
# Ubuntu/Debian
sudo apt-get install mysql-client

# macOS
brew install mysql-client
```

### "Access denied"

Kontrollera att användaren i `.env` har rätt behörigheter:

```sql
GRANT SELECT, LOCK TABLES ON parkeringbrf.* TO 'parkering'@'%';
FLUSH PRIVILEGES;
```

### "Database does not exist"

Kontrollera att `DB_NAME` i `.env` är korrekt.
