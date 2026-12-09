import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RiotVerificationModule } from '../riot/riot-verification.module';
import { AdminController, AdminGuard } from './admin.controller';

@Module({
  imports: [AuthModule, RiotVerificationModule],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}
