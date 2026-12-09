import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MeController } from './me.controller';
import { MeService } from './me.service';
import { RiotVerificationModule } from '../riot/riot-verification.module';

@Module({
  imports: [AuthModule, RiotVerificationModule],
  controllers: [MeController],
  providers: [MeService],
})
export class MeModule {}
