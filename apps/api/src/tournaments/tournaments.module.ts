import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminGuard } from '../admin/admin.guard';
import { RiotResultImporter } from './riot-import.service';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';

@Module({
  imports: [AuthModule],
  controllers: [TournamentsController],
  providers: [TournamentsService, RiotResultImporter, AdminGuard],
})
export class TournamentsModule {}
