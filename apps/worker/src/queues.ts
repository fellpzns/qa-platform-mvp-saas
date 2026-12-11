import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { QUEUE_NAMES, type CiIngestionJob, type EvidenceRedactionJob } from '@qa/shared';
import { handleCiIngestion, handleEvidenceRedaction } from './processors';

export function createQueues(connection: ConnectionOptions): {
  ciIngestion: Queue<CiIngestionJob>;
  evidenceRedaction: Queue<EvidenceRedactionJob>;
} {
  return {
    ciIngestion: new Queue<CiIngestionJob>(QUEUE_NAMES.ciIngestion, { connection }),
    evidenceRedaction: new Queue<EvidenceRedactionJob>(QUEUE_NAMES.evidenceRedaction, {
      connection,
    }),
  };
}

export function startWorkers(redisUrl: string): Worker[] {
  const parsed = new URL(redisUrl);
  const connection: ConnectionOptions = {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    maxRetriesPerRequest: null,
  };
  return [
    new Worker<CiIngestionJob>(
      QUEUE_NAMES.ciIngestion,
      async (job) => handleCiIngestion(job.data),
      { connection },
    ),
    new Worker<EvidenceRedactionJob>(
      QUEUE_NAMES.evidenceRedaction,
      async (job) => handleEvidenceRedaction(job.data),
      { connection },
    ),
  ];
}
