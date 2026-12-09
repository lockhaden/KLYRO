import { Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

export const MAILER = Symbol('MAILER');

/** Sends through SMTP. Locally that is Mailpit (docker compose), UI on :8025. */
export class SmtpMailer implements Mailer {
  private readonly transport;
  constructor(
    host: string,
    port: number,
    private readonly from: string,
  ) {
    this.transport = nodemailer.createTransport({ host, port, secure: false });
  }
  async send(mail: Mail): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}

/** Keeps mail in memory. Used by tests. */
export class MemoryMailer implements Mailer {
  readonly outbox: Mail[] = [];
  async send(mail: Mail): Promise<void> {
    this.outbox.push(mail);
  }
}

const logger = new Logger('Mail');

/**
 * Sends without making the caller wait, so a request takes the same time
 * whether or not it sent an email. Failures are logged, never thrown.
 */
export function sendInBackground(mailer: Mailer, mail: Mail): void {
  mailer.send(mail).catch((error: unknown) => {
    logger.error(`Could not send "${mail.subject}": ${String(error)}`);
  });
}
