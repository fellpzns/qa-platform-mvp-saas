import {
  QUEUE_NAMES,
  ciIngestionJobSchema,
  evidenceRedactionJobSchema,
  type CiIngestionJob,
  type EvidenceRedactionJob,
} from '@qa/shared';

export async function handleCiIngestion(
  job: CiIngestionJob,
): Promise<{ queue: typeof QUEUE_NAMES.ciIngestion; accepted: true }> {
  ciIngestionJobSchema.parse(job);
  return { queue: QUEUE_NAMES.ciIngestion, accepted: true };
}

export async function handleEvidenceRedaction(
  job: EvidenceRedactionJob,
): Promise<{ queue: typeof QUEUE_NAMES.evidenceRedaction; accepted: true }> {
  evidenceRedactionJobSchema.parse(job);
  return { queue: QUEUE_NAMES.evidenceRedaction, accepted: true };
}
