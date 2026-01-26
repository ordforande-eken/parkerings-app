import { getUserFromToken } from '../services/auth.js';

/**
 * Middleware för att kräva autentisering
 */
export async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '') || 
                req.cookies?.token;

  if (!token) {
    return res.status(401).json({ error: 'Ingen autentisering' });
  }

  const user = await getUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Ogiltig token' });
  }

  req.user = user;
  next();
}

/**
 * Middleware för att kräva superanvändare eller admin
 * Kör först requireAuth för att sätta req.user
 */
export async function requireAdmin(req, res, next) {
  // Kör auth först
  await requireAuth(req, res, async () => {
    if (!req.user.is_superuser && !req.user.isAdmin) {
      return res.status(403).json({ error: 'Kräver admin-behörighet' });
    }
    next();
  });
}

/**
 * Middleware för att kräva superanvändare
 * Kör först requireAuth för att sätta req.user
 */
export async function requireSuperuser(req, res, next) {
  // Kör auth först
  await requireAuth(req, res, async () => {
    if (!req.user.is_superuser) {
      return res.status(403).json({ error: 'Kräver superanvändare-behörighet' });
    }
    next();
  });
}
