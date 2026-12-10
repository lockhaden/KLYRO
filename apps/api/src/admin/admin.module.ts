import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RiotVerificationModule } from '../riot/riot-verification.module';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';

@Module({
  imports: [AuthModule, RiotVerificationModule],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}
