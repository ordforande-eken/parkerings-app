#!/bin/bash

# Database Export Script för Eken Parkering
# Exporterar både struktur (CREATE) och all data

set -e  # Stoppa vid fel

# Hämta scriptets katalog
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$( cd "$SCRIPT_DIR/.." && pwd )"

# Ladda miljövariabler från .env
if [ ! -f "$PROJECT_ROOT/.env" ]; then
    echo "❌ .env fil saknas i $PROJECT_ROOT"
    exit 1
fi

# Läs .env filen
export $(grep -v '^#' "$PROJECT_ROOT/.env" | xargs)

# Kontrollera att databasvariabler finns
if [ -z "$DB_HOST" ] || [ -z "$DB_USER" ] || [ -z "$DB_PASSWORD" ] || [ -z "$DB_NAME" ]; then
    echo "❌ Databasvariabler saknas i .env filen"
    echo "Kontrollera att DB_HOST, DB_USER, DB_PASSWORD och DB_NAME är satta"
    exit 1
fi

# Skapa backup-mapp om den inte finns
BACKUP_DIR="$PROJECT_ROOT/backups"
mkdir -p "$BACKUP_DIR"

# Generera filnamn med timestamp
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/parkeringbrf_backup_${TIMESTAMP}.sql"

echo "📦 Exporterar databas..."
echo "   Databas: $DB_NAME"
echo "   Host: $DB_HOST"
echo "   Fil: $BACKUP_FILE"

# Exportera databas med mysqldump
# --single-transaction: Säkerställer konsistent backup även under aktivitet
# --routines: Inkluderar stored procedures och functions
# --triggers: Inkluderar triggers
# --events: Inkluderar events
mysqldump \
    --host="$DB_HOST" \
    --port="${DB_PORT:-3306}" \
    --user="$DB_USER" \
    --password="$DB_PASSWORD" \
    --single-transaction \
    --routines \
    --triggers \
    --events \
    --add-drop-database \
    --create-options \
    --complete-insert \
    --extended-insert \
    --quick \
    --lock-tables=false \
    "$DB_NAME" > "$BACKUP_FILE"

# Kontrollera att exporten lyckades
if [ $? -eq 0 ]; then
    # Komprimera backup
    echo "🗜️  Komprimerar backup..."
    gzip "$BACKUP_FILE"
    COMPRESSED_FILE="${BACKUP_FILE}.gz"
    
    # Visa filstorlek
    FILE_SIZE=$(du -h "$COMPRESSED_FILE" | cut -f1)
    
    echo ""
    echo "✅ Databas export klar!"
    echo "   Fil: $COMPRESSED_FILE"
    echo "   Storlek: $FILE_SIZE"
    echo ""
    echo "💡 För att återställa:"
    echo "   gunzip < $COMPRESSED_FILE | mysql -h $DB_HOST -u $DB_USER -p $DB_NAME"
else
    echo "❌ Export misslyckades!"
    rm -f "$BACKUP_FILE"
    exit 1
fi
