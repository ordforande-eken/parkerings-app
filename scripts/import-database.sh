#!/bin/bash

# Database Import Script för Eken Parkering
# Importerar en backup-fil till databasen

set -e  # Stoppa vid fel

# Hämta scriptets katalog
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$( cd "$SCRIPT_DIR/.." && pwd )"

# Kontrollera att backup-fil angivits
if [ -z "$1" ]; then
    echo "❌ Användning: $0 <backup-fil>"
    echo ""
    echo "Exempel:"
    echo "  $0 backups/parkeringbrf_backup_20240125_120000.sql"
    echo "  $0 backups/parkeringbrf_backup_20240125_120000.sql.gz"
    exit 1
fi

BACKUP_FILE="$1"

# Kontrollera om filen är relativ eller absolut
if [[ ! "$BACKUP_FILE" = /* ]]; then
    BACKUP_FILE="$PROJECT_ROOT/$BACKUP_FILE"
fi

# Kontrollera att filen finns
if [ ! -f "$BACKUP_FILE" ]; then
    echo "❌ Backup-fil hittades inte: $BACKUP_FILE"
    exit 1
fi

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
    exit 1
fi

echo "⚠️  VARNING: Detta kommer att skriva över befintlig data i databasen $DB_NAME!"
read -p "Är du säker? (skriv 'JA' för att fortsätta): " CONFIRM

if [ "$CONFIRM" != "JA" ]; then
    echo "❌ Avbrutet."
    exit 1
fi

echo ""
echo "📥 Importerar databas..."
echo "   Fil: $BACKUP_FILE"
echo "   Databas: $DB_NAME"
echo "   Host: $DB_HOST"
echo ""

# Kontrollera om filen är komprimerad
if [[ "$BACKUP_FILE" == *.gz ]]; then
    echo "🗜️  Dekomprimerar och importerar..."
    gunzip -c "$BACKUP_FILE" | mysql \
        --host="$DB_HOST" \
        --port="${DB_PORT:-3306}" \
        --user="$DB_USER" \
        --password="$DB_PASSWORD" \
        "$DB_NAME"
else
    echo "📥 Importerar..."
    mysql \
        --host="$DB_HOST" \
        --port="${DB_PORT:-3306}" \
        --user="$DB_USER" \
        --password="$DB_PASSWORD" \
        "$DB_NAME" < "$BACKUP_FILE"
fi

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Import klar!"
else
    echo ""
    echo "❌ Import misslyckades!"
    exit 1
fi
