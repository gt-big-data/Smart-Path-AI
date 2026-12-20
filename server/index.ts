import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load environment variables before any other imports
const envCandidates = [
    path.resolve(__dirname, '.env'),
    path.resolve(__dirname, '../.env'),
];
const resolvedEnvPath = envCandidates.find((candidate) => fs.existsSync(candidate));
if (resolvedEnvPath) {
    dotenv.config({ path: resolvedEnvPath });
} else {
    dotenv.config();
}

import mongoose from 'mongoose';
import express from 'express';
import passport from 'passport';
import cors from 'cors';
import helmet from 'helmet';
import { apiLimiter, authLimiter, expensiveLimiter } from './utils/rateLimits';
import { createOriginCheck } from './utils/originCheck';
import authRoutes from './auth/routes';
import uploadRoutes from './routes/uploadRoutes';
import graphRoutes from './routes/graphRoutes';
import chatRoutes from './routes/chatRoutes';
import progressRoutes from './routes/progressRoutes';
import quizHistoryRoutes from './routes/quizHistoryRoutes';
import practiceExamRoutes from './routes/practiceExamRoutes';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import axios from 'axios';
import User from './models/User';
import ConceptProgress from './models/ConceptProgress';

import './config/passport';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const rawPort = process.env.PORT;
const parsedPort = rawPort ? parseInt(rawPort, 10) : 4000;
const port = Number.isNaN(parsedPort) ? 4000 : parsedPort;
const corsOriginConfig = process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173';
const corsOrigins = corsOriginConfig.split(',').map((origin) => origin.trim()).filter(Boolean);
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret && isProduction) {
    // A known fallback secret would let anyone forge session cookies.
    throw new Error('SESSION_SECRET must be set when NODE_ENV=production');
}
const sessionStore = process.env.MONGO_URI
    ? MongoStore.create({
        mongoUrl: process.env.MONGO_URI,
        collectionName: 'sessions',
        ttl: 14 * 24 * 60 * 60,
        autoRemove: 'native',
    })
    : undefined;

// Connect to Mongo
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI!);
        let indexes: { name: string; key: Record<string, unknown>; unique?: boolean }[] = [];
        try {
            indexes = await ConceptProgress.collection.listIndexes().toArray();
        } catch (error: any) {
            if (error.code !== 26 && error.codeName !== 'NamespaceNotFound') throw error;
        }
        const oldUserConceptIndex = indexes.find((index) =>
            index.unique &&
            index.key?.user === 1 &&
            index.key?.conceptId === 1 &&
            Object.keys(index.key).length === 2
        );
        if (oldUserConceptIndex) {
            await ConceptProgress.collection.dropIndex(oldUserConceptIndex.name);
            console.log('Removed the obsolete user/concept-only progress index (records preserved)');
        }
        await ConceptProgress.createIndexes();
        console.log('MongoDB connected');
    } catch (err) {
        console.error('Could not connect to MongoDB', err);
        process.exit(1);
    }
};

// CORS
app.use(cors({
    origin: corsOrigins.length <= 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
}));

app.use(express.json());

// Cloud Run / reverse proxies terminate TLS before forwarding to the container.
// Express must trust the proxy so secure cookies are accepted/set correctly.
app.set('trust proxy', 1);

// Security headers. CSP is off because this server only returns JSON, SSE and PDFs
// (a restrictive CSP can stop browsers from rendering the PDF viewer).
app.use(helmet({ contentSecurityPolicy: false }));

// Rate limiting (needs trust proxy above so the client IP is read correctly).
app.use(apiLimiter);
app.use('/auth/login', authLimiter);
app.use('/auth/signup', authLimiter);
app.use('/upload/process-pdf', expensiveLimiter);
app.use('/api/generate-conversation-response', expensiveLimiter);
app.use('/api/practice-exams', (req, res, next) => (req.method === 'POST' ? expensiveLimiter(req, res, next) : next()));

// CSRF: reject state-changing requests from origins we don't recognise (the session cookie is
// SameSite=None in production, so browsers attach it to cross-site form posts).
app.use(createOriginCheck());

// Session middleware (before passport middleware)
app.use(session({
    secret: sessionSecret || 'dev-only-insecure-session-secret',
    resave: false,
    saveUninitialized: false,
    proxy: true,
    ...(sessionStore ? { store: sessionStore } : {}),
    cookie: {
        secure: isProduction, // Required for SameSite=None cookies in production
        sameSite: isProduction ? 'none' : 'lax',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Initialize passport and restore authentication state from session
app.use(passport.initialize());
app.use(passport.session());

// Passport serialization (add these if they're not already present)
passport.serializeUser((user: any, done) => {
    done(null, user._id);
});

passport.deserializeUser(async (id: string, done) => {
    try {
        const user = await User.findById(id);
        done(null, user);
    } catch (err) {
        done(err);
    }
});

// Auth routes
app.use('/auth', authRoutes);

// Upload routes
app.use('/upload', uploadRoutes);

// Graph routes
app.use('/api', graphRoutes);

//Chat Routes
app.use('/chat', chatRoutes);
app.use('/api/chat', chatRoutes);

//Progress Routes (mounted at /api to match existing endpoint usage)
app.use('/api', progressRoutes);

// Quiz History Routes
app.use('/api/quiz-history', quizHistoryRoutes);

// Saved graph-backed practice exams; does not update quiz progress.
app.use('/api/practice-exams', practiceExamRoutes);

app.get('/', (req, res) => {
    res.send('API is running');
  });

// New route: Calls the Flask server and returns its response
app.get('/flask/hi', async (req, res) => {
    try {
        // Call the Flask server on port 5000 (make sure Flask is running)
        const flaskResponse = await axios.get('http://localhost:5000/');
        // Return the HTML/template response from Flask
        res.send(flaskResponse.data);
    } catch (error) {
        console.error(error);
        res.status(500).send('Error calling Flask server');
    }
});

// Start serving only after MongoDB and the scoped progress index are ready.
void connectDB().then(() => {
    app.listen(port, () => {
        console.log(`Server running on http://localhost:${port}`);
    });
});
