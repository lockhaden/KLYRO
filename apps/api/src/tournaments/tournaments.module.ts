import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminGuard } from '../admin/admin.guard';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';

@Module({
  imports: [AuthModule],
  controllers: [TournamentsController],
  providers: [TournamentsService, AdminGuard],
})
export class TournamentsModule {}
