import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth/auth.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { SessionCookie } from './auth/session-cookie';
import { HealthController } from './health/health.controller';
import { OrdersClient } from './orders/orders.client';
import { OrdersController } from './orders/orders.controller';
import { ProductsController } from './orders/products.controller';
import { UsersClient } from './users/users.client';
import { UsersController } from './users/users.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    HttpModule.register({ timeout: 5000 }),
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
