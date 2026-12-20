import { OutboxMessage, ServiceDatabase } from '@app/common';
import { RefreshToken } from '../auth/refresh-token.entity';
import { User } from '../users/user.entity';
import { Init1796672559062 } from './migrations/1796672559062-Init';
import { OrderOutboxBySeq1797627243585 } from './migrations/1797627243585-OrderOutboxBySeq';
import { OutboxCorrelationId1797784348974 } from './migrations/1797784348974-OutboxCorrelationId';
import { RefreshTokens1797786011171 } from './migrations/1797786011171-RefreshTokens';
import { RefreshTokenExpiresIndex1797786942446 } from './migrations/1797786942446-RefreshTokenExpiresIndex';

/** Add new entities and every new migration class here (see CLAUDE.md, "Migrations"). */
export const USERS_DATABASE: ServiceDatabase = {
  nameEnv: 'USERS_DB',
  defaultName: 'users_db',
  entities: [User, RefreshToken, OutboxMessage],
  migrations: [
    Init1796672559062,
    OrderOutboxBySeq1797627243585,
    OutboxCorrelationId1797784348974,
    RefreshTokens1797786011171,
    RefreshTokenExpiresIndex1797786942446,
  ],
};
