import { createWalletScannerWorker } from './wallet-scanner.js';
import { createBundleDetectorWorker } from './bundle-detector.js';
import { createAlertDispatcherWorker } from './alert-dispatcher.js';
import { createHistoricalScanWorker } from './historical-scan.js';
import { logger } from '../lib/logger.js';

export function startWorkers() {
  const walletScanner = createWalletScannerWorker();
  const bundleDetector = createBundleDetectorWorker();
  const alertDispatcher = createAlertDispatcherWorker();
  const historicalScanner = createHistoricalScanWorker();

  logger.info('All BullMQ workers started');

  return { walletScanner, bundleDetector, alertDispatcher, historicalScanner };
}
