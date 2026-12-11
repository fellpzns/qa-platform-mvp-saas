import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    return argon2.hash(password, this.options());
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  private options(): argon2.Options {
    const test = process.env.NODE_ENV === 'test';
    return {
      type: argon2.argon2id,
      memoryCost: test ? 8192 : 19456,
      timeCost: test ? 1 : 2,
      parallelism: 1,
    };
  }
}
