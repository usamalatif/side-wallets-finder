import { createWalletScannerWorker } from './wallet-scanner.js';
import { createBundleDetectorWorker } from './bundle-detector.js';
import { createAlertDispatcherWorker } from './alert-dispatcher.js';
import { logger } from '../lib/logger.js';

export function startWorkers() {
  const walletScanner = createWalletScannerWorker();
  const bundleDetector = createBundleDetectorWorker();
  const alertDispatcher = createAlertDispatcherWorker();

  logger.info('All BullMQ workers started');

  return { walletScanner, bundleDetector, alertDispatcher };
}
