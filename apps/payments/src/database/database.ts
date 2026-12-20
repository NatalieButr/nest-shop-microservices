import { OutboxMessage, ServiceDatabase } from '@app/common';
import { Payment } from '../payments/payment.entity';
import { Init1796672567661 } from './migrations/1796672567661-Init';
import { OrderOutboxBySeq1797627250718 } from './migrations/1797627250718-OrderOutboxBySeq';
import { RefundsAndPaymentClaim1797708016254 } from './migrations/1797708016254-RefundsAndPaymentClaim';
import { PaymentCancelIntent1797713877824 } from './migrations/1797713877824-PaymentCancelIntent';
import { OutboxCorrelationId1797784354431 } from './migrations/1797784354431-OutboxCorrelationId';
import { MoneyChecks1797786885831 } from './migrations/1797786885831-MoneyChecks';

/** Add new entities and every new migration class here (see CLAUDE.md, "Migrations"). */
export const PAYMENTS_DATABASE: ServiceDatabase = {
  nameEnv: 'PAYMENTS_DB',
  defaultName: 'payments_db',
  entities: [Payment, OutboxMessage],
  migrations: [
    Init1796672567661,
    OrderOutboxBySeq1797627250718,
    RefundsAndPaymentClaim1797708016254,
    PaymentCancelIntent1797713877824,
    OutboxCorrelationId1797784354431,
    MoneyChecks1797786885831,
  ],
};
