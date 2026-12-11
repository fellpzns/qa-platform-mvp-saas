import { createEnvironmentSchema, createSprintSchema } from './schemas';

describe('catalog input validation', () => {
  it('rejects impossible calendar dates', () => {
    const invalid = createSprintSchema.safeParse({
      name: 'Fevereiro',
      startDate: '2026-02-31',
      endDate: '2026-03-01',
    });
    const leap = createSprintSchema.safeParse({
      name: 'Bissexto',
      startDate: '2024-02-29',
      endDate: '2024-03-01',
    });
    const nonLeap = createSprintSchema.safeParse({
      name: 'Comum',
      startDate: '2026-02-29',
      endDate: '2026-03-01',
    });
    expect(invalid.success).toBe(false);
    expect(nonLeap.success).toBe(false);
    expect(leap.success).toBe(true);
  });

  it('rejects environment urls that embed credentials', () => {
    const secret = createEnvironmentSchema.safeParse({
      name: 'Preview',
      slug: 'preview',
      baseUrl: 'https://user:pass@preview.example',
    });
    const userOnly = createEnvironmentSchema.safeParse({
      name: 'Preview',
      slug: 'preview',
      baseUrl: 'https://user@preview.example',
    });
    const clean = createEnvironmentSchema.safeParse({
      name: 'Preview',
      slug: 'preview',
      baseUrl: 'https://preview.example/qa',
    });
    expect(secret.success).toBe(false);
    expect(userOnly.success).toBe(false);
    expect(clean.success).toBe(true);
  });
});
