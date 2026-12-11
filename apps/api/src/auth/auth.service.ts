import {
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { TenantRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isOrgWideRole } from '../common/roles';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';

const INVALID_LOGIN = 'E-mail ou senha inválidos';

export type TenantSummary = {
  id: string;
  name: string;
  slug: string;
  role: TenantRole;
  projectCount: number;
};

export type AuthProfile = {
  user: { id: string; email: string; name: string };
  activeTenant: TenantSummary | null;
  tenants: TenantSummary[];
  csrfToken: string;
};

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.passwords.hash('not-a-real-password');
  }

  async login(email: string, password: string): Promise<AuthProfile & { token: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = user
      ? await this.passwords.verify(user.passwordHash, password)
      : await this.passwords.verify(this.dummyHash, password).then(() => false);
    if (!user || !valid || !user.isActive) {
      throw new UnauthorizedException(INVALID_LOGIN);
    }

    await this.sessions.revokeAllForUser(user.id);
    const memberships = await this.prisma.withUserContext(user.id, (tx) =>
      tx.tenantMembership.findMany({
        where: { userId: user.id },
        include: { tenant: true },
        orderBy: { tenant: { name: 'asc' } },
      }),
    );
    const activeTenantId = memberships[0]?.tenantId ?? null;
    const issued = await this.sessions.create({ userId: user.id, activeTenantId });
    const profile = await this.profile(user.id, activeTenantId, issued.csrfToken);
    return { ...profile, token: issued.token };
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.revoke(sessionId);
  }

  async switchTenant(
    userId: string,
    sessionId: string,
    tenantId: string,
  ): Promise<AuthProfile & { token: string }> {
    const membership = await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId, userId } },
      }),
    );
    if (!membership) {
      throw new ForbiddenException('Você não pertence a esta organização');
    }
    await this.sessions.revoke(sessionId);
    const issued = await this.sessions.create({ userId, activeTenantId: tenantId });
    const profile = await this.profile(userId, tenantId, issued.csrfToken);
    return { ...profile, token: issued.token };
  }

  async profile(
    userId: string,
    activeTenantId: string | null,
    csrfToken: string,
  ): Promise<AuthProfile> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const memberships = await this.prisma.withUserContext(userId, (tx) =>
      tx.tenantMembership.findMany({
        where: { userId },
        include: { tenant: true },
        orderBy: { tenant: { name: 'asc' } },
      }),
    );

    const tenants: TenantSummary[] = [];
    for (const membership of memberships) {
      const projectCount = await this.prisma.withTenantContext(membership.tenantId, (tx) => {
        if (isOrgWideRole(membership.role)) return tx.project.count();
        return tx.projectMembership.count({ where: { userId } });
      });
      tenants.push({
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        role: membership.role,
        projectCount,
      });
    }

    return {
      user: { id: user.id, email: user.email, name: user.name },
      activeTenant: tenants.find((tenant) => tenant.id === activeTenantId) ?? null,
      tenants,
      csrfToken,
    };
  }

  async ssoStatus(domain: string): Promise<{
    domain: string;
    enabled: boolean;
    provider: string | null;
  }> {
    const connection = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.sso_lookup_domain', ${domain}, true)`;
      return tx.ssoConnection.findFirst({ where: { domain } });
    });
    return {
      domain,
      enabled: connection?.enabled ?? false,
      provider: connection?.provider ?? null,
    };
  }
}
