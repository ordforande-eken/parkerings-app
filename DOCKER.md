# Docker Deployment Guide - Eken Parkering

Denna guide beskriver hur man kör appen med Docker och Docker Compose.

## Förutsättningar

- Docker installerat
- Docker Compose installerat
- `.env` fil konfigurerad

## Snabbstart

### Produktion

```bash
# Bygg och starta alla containers
docker-compose up -d

# Visa loggar
docker-compose logs -f

# Stoppa
docker-compose down
```

### Utveckling

```bash
# Starta med hot reload
docker-compose -f docker-compose.dev.yml up

# I bakgrunden
docker-compose -f docker-compose.dev.yml up -d
```

## Konfiguration

### Miljövariabler

Skapa en `.env` fil i projektets rot med alla nödvändiga variabler. Se `.env.example` för referens.

**Viktigt för Docker:**
- `DB_HOST=mariadb` (använd service-namnet från docker-compose)
- `DB_PORT=3306`
- `DB_USER`, `DB_PASSWORD`, `DB_NAME` måste matcha MariaDB-containerns inställningar

### Exempel .env för Docker

```env
NODE_ENV=production
PORT=3001

# Database (använd service-namnet)
DB_HOST=mariadb
DB_PORT=3306
DB_USER=parkering
DB_PASSWORD=ditt-lösenord
DB_NAME=parkeringbrf

# JWT
JWT_SECRET=ditt-jwt-secret

# SMS (46elks)
SMS_ENABLED=true
ELKS_USERNAME=ditt-username
ELKS_PASSWORD=ditt-password
ELKS_FROM=EkenPark

# Email
EMAIL_ENABLED=true
EMAIL_FROM=noreply@eken-alno.se

# CORS
ALLOWED_ORIGINS=http://localhost,https://parkering.eken-alno.se
```

## Services

### Backend
- **Port:** 3001
- **Health check:** http://localhost:3001/health
- **API:** http://localhost:3001/api

### Frontend
- **Port:** 80 (produktion) eller 5173 (utveckling)
- **URL:** http://localhost

### MariaDB
- **Port:** 3306
- **Data:** Persistent volume `mariadb-data`
- **Init:** Kör automatiskt schema.sql och seed.sql vid första start

## Kommandon

### Bygga images

```bash
# Bygg alla
docker-compose build

# Bygg specifik service
docker-compose build backend
```

### Hantera containers

```bash
# Starta
docker-compose up -d

# Stoppa
docker-compose down

# Starta om
docker-compose restart

# Starta om specifik service
docker-compose restart backend
```

### Loggar

```bash
# Alla loggar
docker-compose logs -f

# Specifik service
docker-compose logs -f backend

# Senaste 100 raderna
docker-compose logs --tail=100 backend
```

### Databas

```bash
# Anslut till databasen
docker-compose exec mariadb mysql -u parkering -p parkeringbrf

# Backup
docker-compose exec mariadb mysqldump -u parkering -p parkeringbrf > backup.sql

# Restore
docker-compose exec -T mariadb mysql -u parkering -p parkeringbrf < backup.sql
```

### Uppdateringar

```bash
# 1. Hämta senaste kod
git pull

# 2. Bygg om images
docker-compose build

# 3. Starta om
docker-compose up -d

# Eller allt i ett
docker-compose up -d --build
```

## Felsökning

### Containers startar inte

```bash
# Kolla status
docker-compose ps

# Kolla loggar
docker-compose logs

# Kolla om portar är upptagna
lsof -i :3001
lsof -i :80
lsof -i :3306
```

### Databasanslutning fungerar inte

1. Kontrollera att MariaDB-containern körs: `docker-compose ps`
2. Kontrollera att `DB_HOST=mariadb` i `.env`
3. Testa anslutning: `docker-compose exec backend ping mariadb`

### Frontend kan inte nå backend

1. Kontrollera nätverk: `docker network ls`
2. Kontrollera att båda containers är i samma nätverk
3. I utvecklingsläge, kontrollera `VITE_API_URL` i frontend

### Volumes

```bash
# Lista volumes
docker volume ls

# Ta bort volume (varning: raderar data!)
docker volume rm parkerings-app_mariadb-data

# Inspektera volume
docker volume inspect parkerings-app_mariadb-data
```

## Produktionsdeployment

### Med extern databas

Om du använder en extern MariaDB-instans (inte container):

1. Kommentera ut `mariadb`-servicen i `docker-compose.yml`
2. Sätt `DB_HOST` till extern IP i `.env`
3. Se till att brandväggen tillåter anslutning

### Med SSL/HTTPS

För produktion med HTTPS, använd en reverse proxy (Nginx/Traefik) framför frontend-containern.

### Backup-strategi

```bash
# Backup databas dagligen
docker-compose exec mariadb mysqldump -u parkering -p parkeringbrf | gzip > backup_$(date +%Y%m%d).sql.gz

# Automatisera med cron
0 2 * * * cd /path/to/parkerings-app && docker-compose exec -T mariadb mysqldump -u parkering -p'password' parkeringbrf | gzip > backups/backup_$(date +\%Y\%m\%d).sql.gz
```

## Performance

### Resursbegränsningar

Lägg till i `docker-compose.yml`:

```yaml
services:
  backend:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
```

## Säkerhet

- ✅ Använd starka lösenord i `.env`
- ✅ Begränsa exponerade portar
- ✅ Använd secrets management i produktion
- ✅ Uppdatera images regelbundet: `docker-compose pull`
- ✅ Använd read-only root filesystem där möjligt
