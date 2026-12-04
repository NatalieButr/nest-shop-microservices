import { Controller, Get } from '@nestjs/common';

/**
 * Health check — эндпоинт, который дёргают Docker, Kubernetes и балансировщики,
 * чтобы понять, жив ли сервис. Позже добавим сюда проверку соединений с БД и RabbitMQ.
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
