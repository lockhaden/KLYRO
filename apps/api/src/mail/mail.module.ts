import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';
import { MAILER, MemoryMailer, SmtpMailer } from './mailer';

@Global()
@Module({
  providers: [
    {
      provide: MAILER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.mail.transport === 'memory'
          ? new MemoryMailer()
          : new SmtpMailer(config.mail.host, config.mail.port, config.mail.from),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
