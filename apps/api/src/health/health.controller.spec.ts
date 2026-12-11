import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports the process as ok', () => {
    const controller = new HealthController();
    expect(controller.check()).toEqual({ status: 'ok' });
  });
});
