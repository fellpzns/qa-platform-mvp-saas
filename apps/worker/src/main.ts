import { startWorkers } from './queues';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const workers = startWorkers(redisUrl);

async function shutdown(): Promise<void> {
  await Promise.all(workers.map((worker) => worker.close()));
}

process.on('SIGINT', () => {
  void shutdown().finally(() => process.exit(0));
});
process.on('SIGTERM', () => {
  void shutdown().finally(() => process.exit(0));
});

console.log('worker listening on ci-ingestion and evidence-redaction');
