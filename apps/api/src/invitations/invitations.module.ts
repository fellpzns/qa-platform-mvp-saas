import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { InvitationRateLimiter } from './invitation-rate-limiter';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';

@Module({
  imports: [AuthModule],
  controllers: [InvitationsController],
  providers: [InvitationsService, InvitationRateLimiter],
})
export class InvitationsModule {}
