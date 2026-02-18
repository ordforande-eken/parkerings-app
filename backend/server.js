import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Läs .env från projektets rot (två nivåer upp från backend/server.js)
// I Docker är .env i projektets rot, i lokal utveckling också
const envPath = process.env.DOCKER_ENV 
  ? '/app/.env'  // I Docker, om .env kopieras till container
  : join(__dirname, '../.env');
dotenv.config({ path: envPath });
// Fallback till standard .env loading
if (!process.env.DB_HOST) {
    dotenv.config();
}

// Routes
import authRoutes from './routes/auth.js';
import parkingRoutes from './routes/parking.js';
import queueRoutes from './routes/queue.js';
import adminRoutes from './routes/admin.js';
import smsWebhookRoutes from './routes/sms-webhook.js';

// Services
import { cleanupExpiredOTPs } from './services/otp.js';
import { processExpiredOffers } from './services/offer.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false
}));

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://10.1.1.121:5173'];

const isDevelopment = !process.env.NODE_ENV || process.env.NODE_ENV === 'development';

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) {
      return callback(null, true);
    }
    
    // I utvecklingsläge, tillåt alla origins
    if (isDevelopment) {
      console.log(`✅ CORS: Tillåter origin i utvecklingsläge: ${origin}`);
      return callback(null, true);
    }
    
    // I produktion, kontrollera mot allowedOrigins
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    console.warn(`⚠️  CORS: Origin inte tillåten: ${origin}`);
    console.log(`📋 Tillåtna origins: ${allowedOrigins.join(', ')}`);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minuter
  max: 100 // max 100 requests per window
});

app.use('/api/', limiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/parking', parkingRoutes);
app.use('/api/queue', queueRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/sms', smsWebhookRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve static files from frontend/dist in production
if (process.env.NODE_ENV === 'production') {
  const frontendDist = join(__dirname, '../frontend/dist');
  app.use(express.static(frontendDist));
  
  // Serve index.html for all non-API routes (SPA routing)
  app.get('*', (req, res) => {
    // Don't serve index.html for API routes
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(join(frontendDist, 'index.html'));
  });
}

// Cleanup expired OTPs every hour
setInterval(() => {
  cleanupExpiredOTPs().catch(console.error);
}, 60 * 60 * 1000);

// Kolla utgångna erbjudanden varje timme
setInterval(() => {
  processExpiredOffers().catch(console.error);
}, 60 * 60 * 1000);

// Kör direkt vid uppstart också
setTimeout(() => {
  processExpiredOffers().catch(console.error);
}, 5000);

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error'
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
});
