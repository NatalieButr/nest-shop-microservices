import { Controller, Get } from '@nestjs/common';

/**
 * Liveness only: the gateway has no database or broker of its own. Downstream outages show up as
 * 503 on the proxied calls; checking them here would mark the gateway unready for every service hiccup.
 */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'api-gateway',
      timestamp: new Date().toISOString(),
    };
  }
}
