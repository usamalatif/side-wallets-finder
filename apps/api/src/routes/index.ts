import { Router } from 'express';
import webhookRoutes from './webhooks.js';
import authRoutes from './auth.js';
import kolRoutes from './kols.js';
import walletRoutes from './wallets.js';
import feedRoutes from './feed.js';
import bundleRoutes from './bundles.js';
import alertRoutes from './alerts.js';

export const routes = Router();

routes.use('/webhooks', webhookRoutes);
routes.use('/auth', authRoutes);
routes.use('/kols', kolRoutes);
routes.use('/wallets', walletRoutes);
routes.use('/feed', feedRoutes);
routes.use('/bundles', bundleRoutes);
routes.use('/alerts', alertRoutes);
