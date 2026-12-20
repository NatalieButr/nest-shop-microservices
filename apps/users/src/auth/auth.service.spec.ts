import { EVENTS, JwtPayload, OutboxService, UserRegisteredEvent } from '@app/common';
import { FakeOutbox } from '@app/common/testing/fake-outbox';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { EntityManager, QueryFailedError } from 'typeorm';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { RefreshTokensService } from './refresh-tokens.service';

const JWT_SECRET = 'test-secret';

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: '7d2c3b4e-1f0a-4e2b-9c1d-2a3b4c5d6e7f',
    email: 'natalie@example.com',
    passwordHash: 'hash',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let usersService: { findByEmail: jest.Mock; findById: jest.Mock; create: jest.Mock };
  let refreshTokens: { issue: jest.Mock; rotate: jest.Mock; revoke: jest.Mock };
  let users: { rows: User[]; save: jest.Mock };
  let outbox: FakeOutbox;
  const jwtService = new JwtService({ secret: JWT_SECRET, signOptions: { expiresIn: 3600 } });

  beforeEach(() => {
    refreshTokens = {
      issue: jest.fn().mockResolvedValue('refresh-1'),
      rotate: jest.fn(),
      revoke: jest.fn().mockResolvedValue(undefined),
    };
    users = { rows: [], save: jest.fn(async (user: User) => (users.rows.push(user), user)) };
    outbox = new FakeOutbox().register(User, users);
    usersService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      // Like the real UsersService.create: writes through the given transaction manager, if any.
      create: jest.fn((email: string, passwordHash: string, manager?: EntityManager) => {
        const user = makeUser({ email, passwordHash });
        return manager ? manager.save(User, user) : users.save(user);
      }),
    };
    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService,
      outbox as unknown as OutboxService,
      refreshTokens as unknown as RefreshTokensService,
    );
  });

  describe('register', () => {
    it('stores a bcrypt hash instead of the plain password', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await service.register({ email: 'natalie@example.com', password: 'super-secret' });

      const [, passwordHash] = usersService.create.mock.calls[0];
      expect(passwordHash).not.toBe('super-secret');
      await expect(bcrypt.compare('super-secret', passwordHash)).resolves.toBe(true);
    });

    it('normalizes email: trims and lowercases it', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await service.register({ email: '  Natalie@Example.COM ', password: 'super-secret' });

      expect(usersService.findByEmail).toHaveBeenCalledWith('natalie@example.com');
      expect(usersService.create.mock.calls[0][0]).toBe('natalie@example.com');
    });

    it('throws ConflictException when the email is already taken', async () => {
      usersService.findByEmail.mockResolvedValue(makeUser());

      await expect(
        service.register({ email: 'natalie@example.com', password: 'super-secret' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(usersService.create).not.toHaveBeenCalled();
      expect(outbox.stored).toEqual([]);
    });

    it('stores user.registered in the outbox, matching the contract', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      const user = await service.register({
        email: 'natalie@example.com',
        password: 'super-secret',
      });

      expect(outbox.stored).toHaveLength(1);
      const [payload] = outbox.storedEvents(EVENTS.USER_REGISTERED) as UserRegisteredEvent[];
      expect(payload).toEqual({
        userId: user.id,
        email: 'natalie@example.com',
        occurredAt: expect.any(String),
      });
      expect(new Date(payload.occurredAt).toISOString()).toBe(payload.occurredAt);
    });

    it('saves the user and the event in one transaction (passes tx.manager to UsersService.create)', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await service.register({ email: 'natalie@example.com', password: 'super-secret' });

      expect(outbox.transaction).toHaveBeenCalledTimes(1);
      expect(outbox.writesOf(User)).toHaveLength(1);
    });

    it('rolls back the user when the event cannot be stored', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      outbox.failNextPublish();

      await expect(
        service.register({ email: 'natalie@example.com', password: 'super-secret' }),
      ).rejects.toThrow('outbox insert failed');
      expect(users.rows).toEqual([]);
      expect(outbox.stored).toEqual([]);
    });

    it('never returns the password hash', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      const user = await service.register({
        email: 'natalie@example.com',
        password: 'super-secret',
      });

      expect(user).not.toHaveProperty('passwordHash');
      expect(user).toEqual(
        expect.objectContaining({ id: expect.any(String), email: 'natalie@example.com' }),
      );
    });

    // Two concurrent requests with the same email both pass findByEmail;
    // the second INSERT then fails on the unique constraint of users.email.
    describe('concurrent registration with the same email', () => {
      const dbError = (code: string) =>
        new QueryFailedError(
          'INSERT INTO "users" ...',
          [],
          Object.assign(new Error(`database error ${code}`), { code }),
        );

      it('turns a unique violation (23505) into ConflictException', async () => {
        usersService.findByEmail.mockResolvedValue(null);
        usersService.create.mockRejectedValue(dbError('23505'));

        await expect(
          service.register({ email: 'natalie@example.com', password: 'super-secret' }),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(outbox.stored).toEqual([]);
      });

      it('does not hide other database errors', async () => {
        usersService.findByEmail.mockResolvedValue(null);
        const connectionLost = dbError('08006');
        usersService.create.mockRejectedValue(connectionLost);

        await expect(
          service.register({ email: 'natalie@example.com', password: 'super-secret' }),
        ).rejects.toBe(connectionLost);
      });
    });
  });

  describe('login', () => {
    it('returns a JWT with sub and email for valid credentials', async () => {
      const user = makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) });
      usersService.findByEmail.mockResolvedValue(user);

      const { accessToken } = await service.login({
        email: 'natalie@example.com',
        password: 'super-secret',
      });

      const payload = await jwtService.verifyAsync<JwtPayload>(accessToken);
      expect(payload.sub).toBe(user.id);
      expect(payload.email).toBe(user.email);
    });

    it('starts a session: a refresh token for this user', async () => {
      const user = makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) });
      usersService.findByEmail.mockResolvedValue(user);

      const { refreshToken } = await service.login({
        email: 'natalie@example.com',
        password: 'super-secret',
      });

      expect(refreshToken).toBe('refresh-1');
      expect(refreshTokens.issue).toHaveBeenCalledWith(user.id);
    });

    it('throws UnauthorizedException for a wrong password', async () => {
      usersService.findByEmail.mockResolvedValue(
        makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) }),
      );

      await expect(
        service.login({ email: 'natalie@example.com', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('runs bcrypt for an unknown email too, so timing does not reveal registered emails', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      const compare = jest.spyOn(bcrypt, 'compare');

      await expect(
        service.login({ email: 'ghost@example.com', password: 'whatever1' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(compare).toHaveBeenCalledWith('whatever1', expect.stringMatching(/^\$2[aby]\$10\$/));
      compare.mockRestore();
    });

    it('gives the same error for an unknown email and a wrong password', async () => {
      usersService.findByEmail.mockResolvedValue(null);
      const unknownEmail = await service
        .login({ email: 'ghost@example.com', password: 'whatever1' })
        .catch((e: Error) => e);

      usersService.findByEmail.mockResolvedValue(
        makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) }),
      );
      const wrongPassword = await service
        .login({ email: 'natalie@example.com', password: 'whatever1' })
        .catch((e: Error) => e);

      expect(unknownEmail).toBeInstanceOf(UnauthorizedException);
      expect(wrongPassword).toBeInstanceOf(UnauthorizedException);
      expect((unknownEmail as Error).message).toBe((wrongPassword as Error).message);
    });
  });

  describe('refresh', () => {
    it('rotates the refresh token and signs a new access JWT for its user', async () => {
      const user = makeUser();
      refreshTokens.rotate.mockResolvedValue({ userId: user.id, refreshToken: 'refresh-2' });
      usersService.findById.mockResolvedValue(user);

      const tokens = await service.refresh({ refreshToken: 'refresh-1' });

      expect(refreshTokens.rotate).toHaveBeenCalledWith('refresh-1');
      expect(tokens.refreshToken).toBe('refresh-2');
      expect((await jwtService.verifyAsync<JwtPayload>(tokens.accessToken)).sub).toBe(user.id);
    });

    it('401 when the user no longer exists', async () => {
      refreshTokens.rotate.mockResolvedValue({ userId: 'gone', refreshToken: 'refresh-2' });
      usersService.findById.mockResolvedValue(null);

      await expect(service.refresh({ refreshToken: 'refresh-1' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('passes a 401 from the token store through', async () => {
      refreshTokens.rotate.mockRejectedValue(new UnauthorizedException());

      await expect(service.refresh({ refreshToken: 'stolen' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('revokes the session of the refresh token', async () => {
      await service.logout({ refreshToken: 'refresh-1' });

      expect(refreshTokens.revoke).toHaveBeenCalledWith('refresh-1');
    });
  });
});
