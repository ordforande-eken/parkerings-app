#!/bin/bash

# Script för att hitta OTP-koder i loggar

echo "🔍 Söker efter OTP-koder i loggar...\n"

# Kolla PM2 loggar
if command -v pm2 &> /dev/null; then
    echo "📋 PM2 loggar:"
    pm2 logs parkerings-app --lines 50 --nostream | grep -i -A 5 -B 5 "OTP\|kod\|SMS"
    echo ""
fi

# Kolla loggfiler
if [ -f "logs/pm2-out.log" ]; then
    echo "📋 Loggfil (pm2-out.log):"
    tail -100 logs/pm2-out.log | grep -i -A 5 -B 5 "OTP\|kod\|SMS"
    echo ""
fi

if [ -f "logs/pm2-error.log" ]; then
    echo "📋 Fel-logg (pm2-error.log):"
    tail -100 logs/pm2-error.log | grep -i -A 5 -B 5 "OTP\|kod\|SMS"
    echo ""
fi

echo "💡 Tips:"
echo "   - Om backend körs i en terminal, kolla där för OTP-koden"
echo "   - I utvecklingsläge visas koden när SMS misslyckas"
echo "   - Koden är 6 siffror och visas mellan ═══ linjer"
