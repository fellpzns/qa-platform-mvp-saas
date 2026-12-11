import { BadRequestException } from '@nestjs/common';
import { createProjectSchema } from '@qa/shared';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(createProjectSchema);

  it('returns the parsed project payload', () => {
    expect(pipe.transform({ code: ' WEB ', name: ' Checkout ' })).toEqual({
      code: 'WEB',
      name: 'Checkout',
    });
  });

  it('rejects an invalid payload with a bad request', () => {
    expect(() => pipe.transform({ code: '', name: '' })).toThrow(BadRequestException);
  });
});
