import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomToken, sha256 } from '../common/crypto';

export type IssuedSession = {
  token: string;
  csrfToken: string;
  sessionId: string;
};

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  issueMaterial(): { token: string; tokenHash: string; csrfToken: string } {
    const token = randomToken();
    return { token, tokenHash: sha256(token), csrfToken: randomToken() };
  }

  async create(input: {
    userId: string;
    activeTenantId: string | null;
  }): Promise<IssuedSession> {
    const material = this.issueMaterial();
    const days = Number(process.env.SESSION_TTL_DAYS ?? 7);
    const ttl = (Number.isFinite(days) && days > 0 ? days : 7) * 24 * 60 * 60 * 1000;
    const session = await this.prisma.session.create({
      data: {
        userId: input.userId,
        tokenHash: material.tokenHash,
        csrfToken: material.csrfToken,
        activeTenantId: input.activeTenantId,
        expiresAt: new Date(Date.now() + ttl),
      },
    });
    return {
      token: material.token,
      csrfToken: material.csrfToken,
      sessionId: session.id,
    };
  }

  async findByRawToken(rawToken: string) {
    return this.prisma.session.findUnique({
      where: { tokenHash: sha256(rawToken) },
      include: { user: true },
    });
  }

  async findValid(rawToken: string) {
    const session = await this.findByRawToken(rawToken);
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    if (!session.user.isActive) return null;
    return session;
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
