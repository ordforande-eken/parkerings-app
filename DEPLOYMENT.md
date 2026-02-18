# Deployment Guide - Eken Parkering

Denna guide beskriver hur man installerar och kör appen i produktionsmiljö.

## Docker Deployment (Rekommenderat)

För enklast deployment, använd Docker Compose. Se [DOCKER.md](./DOCKER.md) för detaljerad guide.

**Snabbstart:**
```bash
docker-compose up -d
```

## Manuell Installation

Denna guide beskriver manuell installation utan Docker.

## Förutsättningar

- Node.js 18+ installerat
- MariaDB databas tillgänglig
- PM2 installerat (för process management)
- Reverse proxy (Nginx/Apache) rekommenderas

## Installation

### 1. Installera beroenden

```bash
# I projektets rot
npm run install:all
```

Detta installerar beroenden för root, frontend och backend.

### 2. Konfigurera miljövariabler

Kopiera `.env.example` till `.env` och fyll i värdena:

```bash
cp .env.example .env
nano .env  # eller din favorit-editor
```

**Viktiga inställningar:**
- `JWT_SECRET`: Generera en säker nyckel: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `NODE_ENV=production`
- `ALLOWED_ORIGINS`: Lista över tillåtna domäner (separera med komma)
- Databasuppgifter
- SMS-uppgifter (46elks)

### 3. Bygg frontend

```bash
npm run build
```

Detta skapar en produktionsbyggnad i `frontend/dist/`.

### 4. Starta applikationen

#### Med PM2 (rekommenderat)

```bash
# Installera PM2 globalt om inte redan gjort
npm install -g pm2

# Starta appen
pm2 start ecosystem.config.js

# Spara PM2-konfiguration
pm2 save

# Konfigurera PM2 att starta vid systemstart
pm2 startup
```

#### Manuellt

```bash
npm start
```

## Nginx Konfiguration (Rekommenderat)

Skapa en Nginx-konfiguration för reverse proxy:

```nginx
server {
    listen 80;
    server_name parkering.eken-alno.se;

    # Omdirigera till HTTPS (om SSL är konfigurerat)
    # return 301 https://$server_name$request_uri;

    location / {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Health check endpoint
    location /health {
        proxy_pass http://localhost:3001/health;
        access_log off;
    }
}
```

## SSL/HTTPS (Rekommenderat)

Använd Let's Encrypt för gratis SSL-certifikat:

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d parkering.eken-alno.se
```

## Uppdateringar

För att uppdatera appen:

```bash
# 1. Hämta senaste koden
git pull

# 2. Installera nya beroenden (om några)
npm run install:all

# 3. Bygg frontend
npm run build

# 4. Starta om med PM2
pm2 restart parkerings-app

# Eller om manuellt:
# Ctrl+C för att stoppa, sedan npm start
```

## Loggar

### PM2 Loggar

```bash
# Visa loggar
pm2 logs parkerings-app

# Visa endast fel
pm2 logs parkerings-app --err

# Rensa loggar
pm2 flush
```

### Applikationsloggar

Loggar sparas i `./logs/` mappen (om den finns).

## Övervakning

### PM2 Status

```bash
pm2 status
pm2 monit
```

### Health Check

```bash
curl http://localhost:3001/health
```

## Felsökning

### Appen startar inte

1. Kontrollera att port 3001 inte är upptagen: `lsof -i :3001`
2. Kontrollera `.env` filen har rätt värden
3. Kontrollera databasan-slutning: `mysql -h 10.1.1.10 -u parkering -p`

### Frontend laddas inte

1. Kontrollera att `npm run build` kördes
2. Kontrollera att `frontend/dist/` mappen finns
3. Kontrollera Nginx-konfigurationen

### SMS fungerar inte

1. Kontrollera 46elks-uppgifter i `.env`
2. Kontrollera att `SMS_ENABLED=true`
3. Kontrollera webhook-URL i 46elks dashboard

## Backup

### Databas

```bash
mysqldump -h 10.1.1.10 -u parkering -p parkeringbrf > backup_$(date +%Y%m%d).sql
```

### Applikation

```bash
tar -czf parkerings-app-backup-$(date +%Y%m%d).tar.gz \
  --exclude='node_modules' \
  --exclude='frontend/dist' \
  --exclude='.git' \
  .
```

## Säkerhet

- ✅ Använd starka lösenord i `.env`
- ✅ Begränsa databasåtkomst till appservern
- ✅ Använd HTTPS i produktion
- ✅ Uppdatera beroenden regelbundet: `npm audit`
- ✅ Begränsa CORS till endast nödvändiga domäner
- ✅ Använd rate limiting (redan implementerat)

## Support

För problem eller frågor, kontakta systemadministratören.
