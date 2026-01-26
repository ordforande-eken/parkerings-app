# Deployment Checklist - Eken Parkering

Använd denna checklista innan du deployar till produktion.

## Pre-Deployment

### Miljövariabler
- [ ] `.env` fil skapad från `.env.example`
- [ ] `JWT_SECRET` genererad och satt (stark nyckel)
- [ ] `NODE_ENV=production` satt
- [ ] Databasuppgifter korrekta
- [ ] 46elks-uppgifter korrekta
- [ ] `ALLOWED_ORIGINS` satt med produktionsdomäner
- [ ] `PORT` satt (standard: 3001)

### Databas
- [ ] Databas tillgänglig från produktionsservern
- [ ] Databasschema uppdaterat (kör `backend/scripts/setup-db.js` om nödvändigt)
- [ ] Backup av befintlig databas tagen (om uppdatering)

### Säkerhet
- [ ] `.env` fil är i `.gitignore` (kontrollera)
- [ ] Starka lösenord används
- [ ] CORS begränsad till produktionsdomäner
- [ ] Rate limiting aktiverat (redan implementerat)

## Deployment

### Installation
- [ ] `npm run install:all` körts
- [ ] `npm run build` körts framgångsrikt
- [ ] `frontend/dist/` mappen finns och innehåller filer

### Process Management
- [ ] PM2 installerat (`npm install -g pm2`)
- [ ] `ecosystem.config.js` kontrollerad
- [ ] Loggmapp skapad (`mkdir -p logs`)

### Start
- [ ] Appen startad med PM2 eller manuellt
- [ ] Health check fungerar: `curl http://localhost:3001/health`
- [ ] Frontend laddas korrekt
- [ ] API-svar fungerar

## Post-Deployment

### Funktionstester
- [ ] Inloggning fungerar (OTP)
- [ ] SMS skickas korrekt
- [ ] Webhook tar emot SMS-svar
- [ ] Admin-panel fungerar
- [ ] Kösystem fungerar
- [ ] Erbjudanden skickas korrekt

### Övervakning
- [ ] PM2 status kontrollerad (`pm2 status`)
- [ ] Loggar kontrollerade (`pm2 logs`)
- [ ] Inga fel i loggarna
- [ ] Databasanslutning fungerar

### Nginx/Reverse Proxy (om används)
- [ ] Nginx konfigurerad
- [ ] SSL-certifikat installerat (om HTTPS)
- [ ] Proxy fungerar
- [ ] Domän pekar korrekt

### Backup
- [ ] Backup-strategi på plats
- [ ] Databasbackup schemalagd
- [ ] Applikationsbackup schemalagd

## Rollback Plan

Om något går fel:

1. **Stoppa appen**: `pm2 stop parkerings-app`
2. **Återställ från backup** (om nödvändigt)
3. **Kontrollera loggar**: `pm2 logs parkerings-app`
4. **Åtgärda problem**
5. **Starta om**: `pm2 restart parkerings-app`

## Support

Om problem uppstår:
1. Kontrollera loggar: `pm2 logs parkerings-app`
2. Kontrollera health: `curl http://localhost:3001/health`
3. Kontrollera databasanslutning
4. Kontakta systemadministratör
