import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { EmailMessage } from './templates';

/**
 * Sends emails via SMTP (Mailtrap sandbox in dev).
 * Without MAIL_HOST/MAIL_USER it only logs the email, so the service runs with zero setup.
 */
@Injectable()
export class MailerService implements OnModuleDestroy {
  private readonly logger = new Logger(MailerService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    this.from = config.get<string>('MAIL_FROM', 'Nest Shop <no-reply@nest-shop.local>');
    const host = config.get<string>('MAIL_HOST');
    const user = config.get<string>('MAIL_USER');

    this.transporter =
      host && user
        ? createTransport({
            host,
            port: Number(config.get('MAIL_PORT', 2525)),
            auth: { user, pass: config.get<string>('MAIL_PASS') },
          })
        : null;

    if (!this.transporter) {
      this.logger.warn('MAIL_HOST/MAIL_USER not set: emails will be logged, not sent');
    }
  }

  async send(to: string, message: EmailMessage): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`[dry-run] to=${to} subject="${message.subject}" text="${message.text}"`);
      return;
    }
    const info = await this.transporter.sendMail({ from: this.from, to, ...message });
    this.logger.log(`Sent "${message.subject}" to ${to} (${info.messageId})`);
  }

  onModuleDestroy() {
    this.transporter?.close();
  }
}
