import {
  IdempotencyService,
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderPaidEvent,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  UserRegisteredEvent,
} from '@app/common';
import { Repository } from 'typeorm';
import { UserContact } from '../contacts/user-contact.entity';
import { MailerService } from '../mail/mailer.service';
import {
  orderCancelledEmail,
  orderCreatedEmail,
  orderPaidEmail,
  paymentFailedEmail,
  paymentRefundedEmail,
  welcomeEmail,
} from '../mail/templates';
import { NotificationsService } from './notifications.service';

const ALICE = 'a1a1a1a1-0000-4000-8000-000000000001';
const STRANGER = 'f0f0f0f0-0000-4000-8000-00000000000f';
const ORDER_ID = 'c3c3c3c3-0000-4000-8000-000000000003';
const NOW = '2026-12-07T10:00:00.000Z';

const userRegistered = (userId = ALICE, email = 'alice@example.com'): UserRegisteredEvent => ({
  userId,
  email,
  occurredAt: NOW,
});

const orderCancelled = (userId = ALICE): OrderCancelledEvent => ({
  orderId: ORDER_ID,
  userId,
  totalAmount: 9900,
  reason: 'Payment timed out',
  occurredAt: NOW,
});

const paymentRefunded = (userId = ALICE): PaymentRefundedEvent => ({
  paymentId: 'd4d4d4d4-0000-4000-8000-000000000004',
  orderId: ORDER_ID,
  userId,
  amount: 9900,
  reason: 'Payment timed out',
  occurredAt: NOW,
});

const orderCreated = (userId = ALICE): OrderCreatedEvent => ({
  orderId: ORDER_ID,
  userId,
  items: [{ productId: '11111111-1111-4111-8111-111111111111', quantity: 1, unitPrice: 12900 }],
  totalAmount: 12900,
  occurredAt: NOW,
});

const orderPaid = (userId = ALICE): OrderPaidEvent => ({
  orderId: ORDER_ID,
  userId,
  totalAmount: 12900,
  paymentId: 'd4d4d4d4-0000-4000-8000-000000000004',
  occurredAt: NOW,
});

const paymentFailed = (userId = ALICE): PaymentFailedEvent => ({
  orderId: ORDER_ID,
  userId,
  reason: 'Card declined',
  occurredAt: NOW,
});

/**
 * In-memory stand-in for Repository<UserContact> keyed by the primary key (userId).
 * save/upsert behave like an upsert; insert fails on a duplicate key like Postgres does (23505).
 */
class InMemoryContacts {
  rows = new Map<string, UserContact>();

  create = jest.fn((data: Partial<UserContact>) => ({ ...data }) as UserContact);

  save = jest.fn(async (entity: Partial<UserContact>) => this.put(entity));

  upsert = jest.fn(async (entity: Partial<UserContact>) => {
    this.put(entity);
    return { identifiers: [], generatedMaps: [], raw: [] };
  });

  insert = jest.fn(async (entity: Partial<UserContact>) => {
    if (this.rows.has(entity.userId!)) {
      throw Object.assign(new Error('duplicate key value violates unique constraint'), {
        code: '23505',
      });
    }
    this.put(entity);
    return { identifiers: [], generatedMaps: [], raw: [] };
  });

  findOneBy = jest.fn(async (where: Partial<UserContact>) => this.rows.get(where.userId!) ?? null);
  findOne = jest.fn(async (options: { where: Partial<UserContact> }) =>
    this.findOneBy(options.where),
  );
  existsBy = jest.fn(async (where: Partial<UserContact>) => this.rows.has(where.userId!));
  exists = jest.fn(async (options: { where: Partial<UserContact> }) =>
    this.existsBy(options.where),
  );

  private put(entity: Partial<UserContact>): UserContact {
    const contact = { ...this.rows.get(entity.userId!), ...entity } as UserContact;
    contact.createdAt ??= new Date();
    this.rows.set(contact.userId, contact);
    return contact;
  }
}

/**
 * Same contract as IdempotencyService.runOnce: the marker and the work's writes are kept only if
 * the work succeeds (one transaction). The manager writes contacts, rolled back on a throw.
 */
class InMemoryIdempotency {
  processed = new Set<string>();

  constructor(private readonly contacts: InMemoryContacts) {}

  runOnce = jest.fn(async (eventId: string, work: (manager: unknown) => Promise<void>) => {
    if (this.processed.has(eventId)) return false;
    const before = new Map(this.contacts.rows);
    const manager = {
      upsert: (_entity: unknown, data: Partial<UserContact>) => this.contacts.upsert(data),
    };
    try {
      await work(manager);
    } catch (error) {
      this.contacts.rows = before;
      throw error;
    }
    this.processed.add(eventId);
    return true;
  });
}

describe('NotificationsService', () => {
  let service: NotificationsService;
  let contacts: InMemoryContacts;
  let mailer: { send: jest.Mock };
  let idempotency: InMemoryIdempotency;

  beforeEach(() => {
    contacts = new InMemoryContacts();
    mailer = { send: jest.fn().mockResolvedValue(undefined) };
    idempotency = new InMemoryIdempotency(contacts);
    service = new NotificationsService(
      contacts as unknown as Repository<UserContact>,
      mailer as unknown as MailerService,
      idempotency as unknown as IdempotencyService,
    );
  });

  describe('onUserRegistered', () => {
    it('stores the contact in the local projection', async () => {
      await service.onUserRegistered(userRegistered(), 'evt-registered');

      expect(contacts.rows.get(ALICE)).toEqual(
        expect.objectContaining({ userId: ALICE, email: 'alice@example.com' }),
      );
    });

    it('sends a welcome email', async () => {
      await service.onUserRegistered(userRegistered(), 'evt-registered');

      expect(mailer.send).toHaveBeenCalledWith('alice@example.com', welcomeEmail(userRegistered()));
    });

    it('ignores a duplicate delivery: one contact, one welcome email', async () => {
      await service.onUserRegistered(userRegistered(), 'evt-registered');
      await service.onUserRegistered(userRegistered(), 'evt-registered');

      expect(contacts.rows.size).toBe(1);
      expect(mailer.send).toHaveBeenCalledTimes(1);
    });

    it('a failed send is retried: the welcome email is not lost', async () => {
      mailer.send.mockRejectedValueOnce(new Error('SMTP down'));

      await expect(service.onUserRegistered(userRegistered(), 'evt-registered')).rejects.toThrow(
        'SMTP down',
      );
      await service.onUserRegistered(userRegistered(), 'evt-registered');

      expect(mailer.send).toHaveBeenCalledTimes(2);
      expect(contacts.rows.get(ALICE)?.email).toBe('alice@example.com');
    });
  });

  describe('order and payment events', () => {
    beforeEach(async () => {
      await service.onUserRegistered(userRegistered(), 'evt-registered');
      mailer.send.mockClear();
    });

    it('order.created → "order received" email to the stored address', async () => {
      await service.onOrderCreated(orderCreated(), 'evt-order');

      expect(mailer.send).toHaveBeenCalledTimes(1);
      expect(mailer.send).toHaveBeenCalledWith(
        'alice@example.com',
        orderCreatedEmail(orderCreated()),
      );
    });

    it('order.paid → "order paid" email', async () => {
      await service.onOrderPaid(orderPaid(), 'evt-paid');

      expect(mailer.send).toHaveBeenCalledWith('alice@example.com', orderPaidEmail(orderPaid()));
    });

    it('payment.failed → "order cancelled" email with the reason', async () => {
      await service.onPaymentFailed(paymentFailed(), 'evt-failed');

      expect(mailer.send).toHaveBeenCalledWith(
        'alice@example.com',
        paymentFailedEmail(paymentFailed()),
      );
    });

    it('order.cancelled (saga timeout) → "order cancelled" email with the reason', async () => {
      await service.onOrderCancelled(orderCancelled(), 'evt-cancelled');

      expect(mailer.send).toHaveBeenCalledWith(
        'alice@example.com',
        orderCancelledEmail(orderCancelled()),
      );
      expect(orderCancelledEmail(orderCancelled()).text).toContain('Payment timed out');
    });

    it('payment.refunded → "refund" email with the amount', async () => {
      await service.onPaymentRefunded(paymentRefunded(), 'evt-refunded');

      expect(mailer.send).toHaveBeenCalledWith(
        'alice@example.com',
        paymentRefundedEmail(paymentRefunded()),
      );
      expect(paymentRefundedEmail(paymentRefunded()).text).toContain('99.00');
    });

    it('sends one email per cancel and per refund, even when they are delivered twice', async () => {
      await service.onOrderCancelled(orderCancelled(), 'evt-cancelled');
      await service.onOrderCancelled(orderCancelled(), 'evt-cancelled');
      await service.onPaymentRefunded(paymentRefunded(), 'evt-refunded');
      await service.onPaymentRefunded(paymentRefunded(), 'evt-refunded');

      expect(mailer.send).toHaveBeenCalledTimes(2);
    });

    it('lets mailer errors propagate, so the message can be retried later', async () => {
      mailer.send.mockRejectedValueOnce(new Error('SMTP timeout'));

      await expect(service.onOrderCreated(orderCreated(), 'evt-order')).rejects.toThrow(
        'SMTP timeout',
      );
    });
  });

  describe('unknown user (registered before notifications existed)', () => {
    it.each([
      [
        'order.created',
        (s: NotificationsService) => s.onOrderCreated(orderCreated(STRANGER), 'evt-1'),
      ],
      ['order.paid', (s: NotificationsService) => s.onOrderPaid(orderPaid(STRANGER), 'evt-2')],
      [
        'payment.failed',
        (s: NotificationsService) => s.onPaymentFailed(paymentFailed(STRANGER), 'evt-3'),
      ],
    ])('%s: sends nothing and does not throw', async (_name, handle) => {
      await expect(handle(service)).resolves.toBeUndefined();
      expect(mailer.send).not.toHaveBeenCalled();
    });
  });

  describe('idempotency (step 6b)', () => {
    beforeEach(async () => {
      await service.onUserRegistered(userRegistered(), 'evt-registered');
      mailer.send.mockClear();
    });

    it.each([
      [
        'order.created',
        (s: NotificationsService, id: string) => s.onOrderCreated(orderCreated(), id),
      ],
      ['order.paid', (s: NotificationsService, id: string) => s.onOrderPaid(orderPaid(), id)],
      [
        'payment.failed',
        (s: NotificationsService, id: string) => s.onPaymentFailed(paymentFailed(), id),
      ],
    ])('%s: a redelivered event (same eventId) sends one email', async (_name, handle) => {
      await handle(service, 'evt-42');
      await handle(service, 'evt-42');

      expect(mailer.send).toHaveBeenCalledTimes(1);
      expect(idempotency.runOnce).toHaveBeenCalledWith('evt-42', expect.any(Function));
    });

    it('different eventIds are different events: two emails', async () => {
      await service.onOrderCreated(orderCreated(), 'evt-1');
      await service.onOrderCreated(orderCreated(), 'evt-2');

      expect(mailer.send).toHaveBeenCalledTimes(2);
    });

    it('a failed send is not marked as processed, so the retry sends the email', async () => {
      mailer.send.mockRejectedValueOnce(new Error('SMTP timeout'));

      await expect(service.onOrderCreated(orderCreated(), 'evt-7')).rejects.toThrow('SMTP timeout');
      await service.onOrderCreated(orderCreated(), 'evt-7');

      expect(mailer.send).toHaveBeenCalledTimes(2);
      expect(idempotency.processed.has('evt-7')).toBe(true);
    });
  });
});
