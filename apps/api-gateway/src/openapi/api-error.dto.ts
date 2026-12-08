import { ApiProperty } from '@nestjs/swagger';

/** Error body of every 4xx/5xx (Nest's default exception format, passed through from the services). */
export class ApiErrorResponse {
  statusCode: number;

  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    description: 'A message, or a list of validation messages for 400.',
  })
  message: string | string[];

  /** HTTP status text, e.g. "Conflict". */
  error?: string;
}
