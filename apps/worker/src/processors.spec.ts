import { QUEUE_NAMES } from '@qa/shared';
import { handleCiIngestion, handleEvidenceRedaction } from './processors';

const tenantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const projectId = 'a1000000-0000-4000-8000-000000000001';

describe('worker processors', () => {
  it('accepts a ci-ingestion job', async () => {
    await expect(
      handleCiIngestion({
        tenantId,
        projectId,
        ciIngestionId: 'a1000000-0000-4000-8000-000000000091',
      }),
    ).resolves.toEqual({ queue: QUEUE_NAMES.ciIngestion, accepted: true });
  });

  it('accepts an evidence-redaction job and rejects a malformed one', async () => {
    await expect(
      handleEvidenceRedaction({
        tenantId,
        projectId,
        evidenceArtifactId: 'a1000000-0000-4000-8000-000000000081',
      }),
    ).resolves.toEqual({ queue: QUEUE_NAMES.evidenceRedaction, accepted: true });

    await expect(
      handleEvidenceRedaction({
        tenantId,
        projectId,
        evidenceArtifactId: 'not-a-uuid',
      }),
    ).rejects.toThrow();
  });
});
