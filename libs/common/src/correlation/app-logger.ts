import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { currentCorrelationId } from './correlation';

type JsonLogOptions = Parameters<ConsoleLogger['getJsonLogObject']>[1];

/**
 * Nest's ConsoleLogger plus the current correlation id.
 * LOG_FORMAT=json: one JSON object per line (for log collectors), `correlationId` as a field.
 * Otherwise readable text with the id in front of the message.
 */
export class AppLogger extends ConsoleLogger {
  constructor(
    private readonly service: string,
    format = process.env.LOG_FORMAT,
  ) {
    super({ json: format === 'json', prefix: service });
  }

  protected getJsonLogObject(message: unknown, options: JsonLogOptions) {
    const correlationId = currentCorrelationId();
    return {
      ...super.getJsonLogObject(message, options),
      service: this.service,
      ...(correlationId && { correlationId }),
    };
  }

  protected formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
  ): string {
    const correlationId = currentCorrelationId();
    return super.formatMessage(
      logLevel,
      message,
      pidMessage,
      formattedLogLevel,
      correlationId ? `${contextMessage}(${correlationId.slice(0, 8)}) ` : contextMessage,
      timestampDiff,
    );
  }
}
