import { Injectable } from '@nestjs/common';
import { LoginRateLimiter } from '../auth/login-rate-limiter';

@Injectable()
export class InvitationRateLimiter extends LoginRateLimiter {
  constructor() {
    super();
    const limit = Number(process.env.INVITE_RATE_LIMIT ?? 30);
    const windowSeconds = Number(process.env.INVITE_RATE_WINDOW_SECONDS ?? 60);
    this.configure(
      Number.isFinite(limit) && limit > 0 ? limit : 30,
      (Number.isFinite(windowSeconds) && windowSeconds > 0 ? windowSeconds : 60) * 1000,
    );
  }
}
