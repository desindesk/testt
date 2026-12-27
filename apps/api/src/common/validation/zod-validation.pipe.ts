import { PipeTransform } from '@nestjs/common';
import { ZodSchema } from 'zod';
import { DomainError } from '@cwos/domain';

export class ZodValidationPipe<T> implements PipeTransform {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new DomainError('VALIDATION_ERROR', 'Something here is not right. Check what you entered and try again.', {
        statusCode: 400,
        details: {
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message
          }))
        }
      });
    }
    return parsed.data;
  }
}
