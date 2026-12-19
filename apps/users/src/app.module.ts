import { HealthModule, postgresOptions, validateEnv } from '@app/common';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { USERS_DATABASE } from './database/database';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { UsersEnv } from './config/users.env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv(UsersEnv) }),
    HealthModule.forService('users'),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        postgresOptions((key) => config.get(key), USERS_DATABASE),
    }),
    UsersModule,
    AuthModule,
  ],
})
export class AppModule {}
