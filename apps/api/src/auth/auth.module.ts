import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditService } from '../audit/audit.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CsrfGuard } from './csrf.guard';
import { LoginRateLimiter } from './login-rate-limiter';
import { PasswordService } from './password.service';
import { ProjectMembershipGuard } from './guards/project-membership.guard';
import { SessionAuthGuard } from './guards/session-auth.guard';
import { SessionService } from './session.service';
import { TenantMembershipGuard } from './guards/tenant-membership.guard';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    SessionService,
    LoginRateLimiter,
    SessionAuthGuard,
    TenantMembershipGuard,
    ProjectMembershipGuard,
    AuditService,
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
  exports: [
    AuthService,
    PasswordService,
    SessionService,
    SessionAuthGuard,
    TenantMembershipGuard,
    ProjectMembershipGuard,
    AuditService,
    LoginRateLimiter,
  ],
})
export class AuthModule {}
