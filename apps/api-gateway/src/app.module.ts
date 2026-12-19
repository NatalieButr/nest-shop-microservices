import { validateEnv } from '@app/common';
import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TOO_MANY_ATTEMPTS } from './auth/auth-throttle';
import { AuthController } from './auth/auth.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { SessionCookie } from './auth/session-cookie';
import { HealthController } from './health/health.controller';
import { OrdersClient } from './orders/orders.client';
import { OrdersController } from './orders/orders.controller';
import { ProductsController } from './orders/products.controller';
import { UsersClient } from './users/users.client';
import { UsersController } from './users/users.controller';
import { GatewayEnv } from './config/gateway.env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv(GatewayEnv) }),
    HttpModule.register({ timeout: 5000 }),
    // Applied only where @AuthThrottle() is used (login, register).
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: Number(config.get('AUTH_THROTTLE_TTL_MS', 60_000)),
            limit: Number(config.get('AUTH_THROTTLE_LIMIT', 10)),
          },
        ],
        errorMessage: TOO_MANY_ATTEMPTS,
      }),
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    UsersController,
    ProductsController,
    OrdersController,
  ],
  providers: [UsersClient, OrdersClient, JwtAuthGuard, SessionCookie],
})
export class AppModule {}
