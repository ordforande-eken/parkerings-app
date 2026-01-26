# Backend API - Parkeringsplatsuthyrning

## Installation

```bash
npm install
```

## Konfiguration

Miljövariabler konfigureras i `.env`-filen i projektets rot (`parkerings-app/.env`).

Kopiera `.env.example` till `.env` i projektets rot:

```bash
# Från projektets rot
cp .env.example .env
```

### Nödvändiga miljövariabler

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` - MariaDB anslutning
- `JWT_SECRET` - Hemlig nyckel för JWT tokens
- `ELKS_USERNAME`, `ELKS_PASSWORD`, `ELKS_FROM_NUMBER` - 46elks SMS API
- `FRONTEND_URL` - URL till frontend (för CORS)

## Databas

Skapa databasen:

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

## Kör server

```bash
npm run dev
```

Server körs på `http://localhost:3001`

## API Endpoints

### Autentisering
- `POST /api/auth/otp/request` - Begär OTP-kod
- `POST /api/auth/otp/verify` - Verifiera OTP och logga in
- `GET /api/auth/me` - Hämta aktuell användare
- `POST /api/auth/logout` - Logga ut

### Parkeringsplatser
- `GET /api/parking/spots` - Hämta alla platser
- `GET /api/parking/spots/available` - Hämta lediga platser
- `POST /api/parking/spots/:id/assign` - Tilldela plats (admin)
- `POST /api/parking/spots/:id/release` - Frigör plats

### Kö
- `POST /api/queue/join` - Ställa sig i kö
- `POST /api/queue/leave` - Lämna kön
- `GET /api/queue/my-position` - Hämta min köposition
- `GET /api/queue/all` - Hämta alla i kön (admin)

### Admin
- `GET /api/admin/users` - Hämta alla användare
- `POST /api/admin/users` - Skapa användare
- `PUT /api/admin/users/:id` - Uppdatera användare
- `DELETE /api/admin/users/:id` - Ta bort användare
- `POST /api/admin/admins` - Utse administratör (superuser)
- `DELETE /api/admin/admins/:id` - Ta bort administratör (superuser)
- `GET /api/admin/audit-log` - Hämta audit log

### SMS Webhook
- `POST /api/sms/webhook` - Webhook för SMS-svar från 46elks
