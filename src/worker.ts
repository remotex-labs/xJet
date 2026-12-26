/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { WorkerDataInterface } from '@services/interfaces/worker-service.interface';

/**
 * Imports
 */

import { runWorker } from '@services/worker.service';
import { parentPort, workerData } from 'worker_threads';

/**
 * Starts the suite when this file runs as a worker thread, which is the only code that runs on load.
 *
 * @remarks
 * {@link runInWorker} starts this file with a {@link WorkerDataInterface} as its `workerData`,
 * and {@link runWorker} posts the bytes of every event back through the port of the thread.
 *
 * @since 2.0.0
 */

if (parentPort) runWorker(<WorkerDataInterface> workerData);
