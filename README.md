# Eken Parkering

Webbapplikation för hantering av parkeringsplatsuthyrning.

## Funktioner

- 🔐 OTP-inloggning via SMS (46elks)
- 🚗 Hantering av parkeringsplatser (Carport & Motorvärmare)
- 📋 Kösystem med automatiska erbjudanden
- 👥 Användarhantering (Superuser, Admin, Vanlig användare)
- 📊 Admin-panel med fullständig kontroll
- 📝 Ändringslogg (Audit log)

## Teknisk Stack

- **Frontend**: Vue 3 + Vite
- **Backend**: Node.js + Express
- **Databas**: MariaDB
- **SMS**: 46elks.com
- **Autentisering**: JWT

## Snabbstart med Docker (Rekommenderat)

```bash
# 1. Konfigurera miljövariabler
cp .env.docker.example .env
# Redigera .env med dina värden

# 2. Starta appen
docker-compose up -d

# Eller använd start-scriptet
./docker/start.sh
```

Appen är nu tillgänglig på:
- **Frontend**: http://localhost
- **Backend API**: http://localhost:3001
- **Health check**: http://localhost:3001/health

Se [DOCKER.md](./DOCKER.md) för detaljerad Docker-guide.

## Utveckling (utan Docker)

### Förutsättningar

- Node.js 18+
- MariaDB databas
- 46elks-konto för SMS

### Installation

```bash
# Installera alla beroenden
npm run install:all

# Kopiera .env.example till .env och fyll i värdena
cp .env.example .env
```

### Kör utvecklingsläge

```bash
# Starta både frontend och backend
npm run dev

# Eller separat:
npm run dev:frontend  # Port 5173
npm run dev:backend   # Port 3001
```

## Produktion (utan Docker)

Se [DEPLOYMENT.md](./DEPLOYMENT.md) för detaljerad deployment-guide.

Kortfattat:

```bash
# Bygg frontend
npm run build

# Starta backend (med PM2 rekommenderat)
pm2 start ecosystem.config.js
```

## Projektstruktur

```
parkerings-app/
├── frontend/          # Vue 3 frontend
│   ├── src/
│   │   ├── views/     # Sidor
│   │   ├── components/ # Komponenter
│   │   ├── stores/     # Pinia stores
│   │   └── api/        # API-klient
│   └── dist/          # Byggoutput (produktion)
├── backend/           # Node.js backend
│   ├── routes/        # API routes
│   ├── services/      # Business logic
│   ├── middleware/    # Express middleware
│   └── config/        # Konfiguration
├── docker/            # Docker konfiguration
│   └── nginx.conf     # Nginx config för frontend
├── docker-compose.yml # Docker Compose för produktion
├── docker-compose.dev.yml # Docker Compose för utveckling
├── .env               # Miljövariabler (ej i git)
└── DOCKER.md          # Docker deployment guide
```

## API Endpoints

- `POST /api/auth/request-otp` - Begär OTP-kod
- `POST /api/auth/verify-otp` - Verifiera OTP och logga in
- `GET /api/parking` - Hämta parkeringsplatser
- `POST /api/queue/join` - Ställ dig i kö
- `POST /api/queue/leave` - Lämna kö
- `POST /api/sms/webhook` - Webhook för SMS-svar

## Säkerhet

- JWT-baserad autentisering
- Rate limiting
- CORS-konfiguration
- Helmet.js för säkerhetsheaders
- Bcrypt för lösenordshashing

## Dokumentation

- [DOCKER.md](./DOCKER.md) - Docker deployment guide
- [DEPLOYMENT.md](./DEPLOYMENT.md) - Manuell deployment guide
- [DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) - Deployment checklista

## Licens

Intern användning - Eken Alno
