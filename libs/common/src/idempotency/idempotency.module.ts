import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdempotencyService } from './idempotency.service';
import { ProcessedEvent } from './processed-event.entity';

/** Import in a consumer module: adds the processed_events table (autoLoadEntities) and IdempotencyService. */
@Module({
  imports: [TypeOrmModule.forFeature([ProcessedEvent])],
  providers: [IdempotencyService],
  exports: [IdempotencyService],
})
export class IdempotencyModule {}
