#!/bin/bash

# Start script för Docker deployment

set -e

echo "🐳 Startar Eken Parkering med Docker..."

# Kontrollera att .env finns
if [ ! -f .env ]; then
    echo "❌ .env fil saknas!"
    echo "Kopiera .env.docker.example till .env och fyll i värdena"
    exit 1
fi

# Välj vilken compose-fil att använda
COMPOSE_FILE="docker-compose.yml"

# Om extern databas används (DB_HOST != mariadb)
if grep -q "DB_HOST=10.1.1.10\|DB_HOST=.*\." .env 2>/dev/null; then
    echo "📡 Använder extern databas"
    COMPOSE_FILE="docker-compose.external-db.yml"
else
    echo "🗄️  Använder container-databas"
fi

# Bygg och starta
echo "🔨 Bygger images..."
docker-compose -f $COMPOSE_FILE build

echo "🚀 Startar containers..."
docker-compose -f $COMPOSE_FILE up -d

echo ""
echo "✅ Appen körs!"
echo ""
echo "📊 Status:"
docker-compose -f $COMPOSE_FILE ps
echo ""
echo "📝 Loggar: docker-compose -f $COMPOSE_FILE logs -f"
echo "🌐 Frontend: http://localhost"
echo "🔧 Backend API: http://localhost:3001"
echo "💚 Health check: http://localhost:3001/health"
