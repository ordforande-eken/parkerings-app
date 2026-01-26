# Frontend - Parkeringsplatsuthyrning

Vue 3 frontend för parkeringsplatsuthyrning.

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

Appen körs på `http://localhost:5173`

## Build

```bash
npm run build
```

## Funktioner

- **Startsida**: Två knappar "Har parkering" och "Ingen parkering"
- **Inloggning**: OTP via SMS/e-post
- **Dashboard**: Se egna uppgifter, parkeringsplats, köposition, lediga platser
- **Admin**: Hantera användare, platser, kö, audit log

## Miljövariabler

Skapa `.env` fil:

```
VITE_API_URL=http://localhost:3001/api
```
