import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { loadDb } from './db/store.js';
import { requireAuth } from './middleware/auth.js';
import { addSseClient } from './services/events.js';

import authRoutes from './routes/auth.js';
import elderlyRoutes from './routes/elderly.js';
import medicationRoutes from './routes/medications.js';
import vitalRoutes from './routes/vitals.js';
import calendarRoutes from './routes/calendar.js';
import alertRoutes from './routes/alerts.js';
import wellnessRoutes from './routes/wellness.js';
import aiRoutes from './routes/ai.js';
import dashboardRoutes from './routes/dashboard.js';
import ragRoutes from './routes/rag.js';
import evaluationRoutes from './routes/evaluation.js';
import privacyRoutes from './routes/privacy.js';
import contactsRoutes from './routes/contacts.js';
import journalRoutes from './routes/journal.js';
import familyBridgeRoutes from './routes/familyBridge.js';
import sheetsSyncRoutes from './routes/sheetsSync.js';

loadDb();

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
// Allow larger payload for multimodal base64 image analysis
app.use(express.json({ limit: '8mb' }));

// Health check (never leaks API key value!)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'An Lão AI Backend API',
    geminiConfigured: Boolean(config.geminiApiKey),
    geminiModel: config.geminiApiKey ? config.geminiModel : 'local-guardrail-v2',
    encryption: 'AES-256-GCM',
    time: new Date().toISOString(),
  });
});

// Real-time SSE stream
app.get('/api/stream', requireAuth, addSseClient);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/elderly-accounts', elderlyRoutes);
app.use('/api/medications', medicationRoutes);
app.use('/api/vitals', vitalRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/wellness', wellnessRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/rag', ragRoutes);
app.use('/api/evaluation', evaluationRoutes);
app.use('/api/privacy', privacyRoutes);
app.use('/api/contacts', contactsRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/family-bridge', familyBridgeRoutes);
app.use('/api/sheets', sheetsSyncRoutes);

// 404 handler
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint không tồn tại.' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: 'Có lỗi xảy ra trên máy chủ. Vui lòng thử lại sau.' });
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`An Lão AI Backend running at http://localhost:${config.port}`);
  console.log(
    `AI mode: ${config.geminiApiKey ? `Live Gemini REST (${config.geminiModel})` : 'Local Vietnamese Guardrails Demo Engine'}`
  );
});

process.on('uncaughtException', (err) => {
  if (err.code === 'ECONNRESET' || err.code === 'EPIPE') return;
  console.error('[Uncaught Exception]', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
  });
}
