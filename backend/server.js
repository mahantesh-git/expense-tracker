const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const User = require('./models/User');
const { protect, getJwtSecret } = require('./middleware/auth');

dotenv.config();

// Fail fast if JWT_SECRET is missing or left as a trivial placeholder
getJwtSecret();

const app = express();

// Security & Optimization Middleware
app.set('trust proxy', 1);
app.use(helmet()); // Sets security headers
app.use(compression()); // Gzip compress responses

// Configure strict CORS origin allowlist (never allow wildcard subdomains with credentials)
const extraCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.FRONTEND_URL,
  ...extraCorsOrigins,
].filter(Boolean);

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(express.json({ limit: '100kb' }));

// Rate Limiting
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { message: 'Too many login attempts. Please try again after 15 minutes.' }
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { message: 'Too many auth requests from this IP, please try again after 15 minutes.' }
});
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  message: { message: 'Too many requests, please slow down.' }
});
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/change-password', loginLimiter);
app.use('/api/auth/forgot-password', loginLimiter);
app.use('/api/auth/reset-password', loginLimiter);
app.use('/api/auth', authLimiter);
app.use('/api', apiLimiter);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/expenses', require('./routes/expenseRoutes'));
app.use('/api/settlements', require('./routes/settlementRoutes'));
app.use('/api/expense-requests', require('./routes/expenseRequestRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/personal', protect, require('./routes/personal.routes'));
app.get('/api/health', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const status = {
    0: 'Offline',
    1: 'Online',
    2: 'Logging in',
    3: 'Logging off'
  };
  return res.status(200).json({
    message: status[dbState] || 'unknown'  });
});

// Database Connection
const PORT = process.env.PORT || 5000;
let MONGODB_URI;
if (process.env.DEVELOPMENT_STATE=="true") {
  console.log('DATABASE_STATE: development database');
  MONGODB_URI = process.env.DEVELOPMENT_DB;
} else {
  console.log('DATABASE_STATE: production database');
  MONGODB_URI = process.env.PRODUCTION_DB;
}

mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log('Connected to MongoDB');

    // Auto-create default admin if no users exist
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.trim().length < 6) {
        throw new Error('ADMIN_PASSWORD must be configured (min 6 chars) before bootstrapping initial admin user');
      }
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD, salt);
      await User.create({
        username: 'admin',
        email: process.env.EMAIL_ADDRESS,
        password: hashedPassword,
        role: 'admin'
      });
      console.log('Initial admin user created (username: admin).');
    }

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
    });

    // Graceful Shutdown
    const shutdown = () => {
      console.log('SIGTERM/SIGINT received: closing HTTP server');
      server.close(() => {
        console.log('HTTP server closed');
        mongoose.connection.close(false).then(() => {
          console.log('MongoDB connection closed');
          process.exit(0);
        });
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });