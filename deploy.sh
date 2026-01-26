#!/bin/bash

# Deployment script för Eken Parkering
# Användning: ./deploy.sh

set -e  # Stoppa vid fel

echo "🚀 Startar deployment av Eken Parkering..."

# Kontrollera att .env finns
if [ ! -f .env ]; then
    echo "❌ .env fil saknas! Kopiera .env.example till .env och fyll i värdena."
    exit 1
fi

# Installera beroenden
echo "📦 Installerar beroenden..."
npm run install:all

# Bygg frontend
echo "🔨 Bygger frontend..."
npm run build

# Kontrollera att build lyckades
if [ ! -d "frontend/dist" ]; then
    echo "❌ Frontend build misslyckades!"
    exit 1
fi

echo "✅ Build klar!"

# Om PM2 är installerat, starta om
if command -v pm2 &> /dev/null; then
    echo "🔄 Startar om med PM2..."
    pm2 restart ecosystem.config.js || pm2 start ecosystem.config.js
    echo "✅ Appen körs med PM2"
    echo "📊 Kör 'pm2 status' för att se status"
    echo "📝 Kör 'pm2 logs' för att se loggar"
else
    echo "⚠️  PM2 inte installerat. Starta manuellt med 'npm start'"
fi

echo ""
echo "✅ Deployment klar!"
echo "🌐 Appen körs på port 3001"
echo "💡 Kontrollera health: curl http://localhost:3001/health"
