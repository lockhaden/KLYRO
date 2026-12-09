import { Module } from '@nestjs/common';
import { PICK_INDEX, RiotVerificationService, cryptoPickIndex } from './riot-verification.service';

@Module({
  providers: [RiotVerificationService, { provide: PICK_INDEX, useValue: cryptoPickIndex }],
  exports: [RiotVerificationService],
})
export class RiotVerificationModule {}
