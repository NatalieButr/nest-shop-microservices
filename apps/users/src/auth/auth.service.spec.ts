import { EVENTS, EventPublisher, JwtPayload } from '@app/common';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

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
  let usersService: { findByEmail: jest.Mock; create: jest.Mock };
  let events: { publish: jest.Mock };
  const jwtService = new JwtService({ secret: JWT_SECRET, signOptions: { expiresIn: 3600 } });

  beforeEach(() => {
    usersService = {
      findByEmail: jest.fn(),
      create: jest.fn((email: string, passwordHash: string) =>
        Promise.resolve(makeUser({ email, passwordHash })),
      ),
    };
    events = { publish: jest.fn().mockResolvedValue(undefined) };
    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService,
      events as unknown as EventPublisher,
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
      expect(events.publish).not.toHaveBeenCalled();
    });

    it('publishes user.registered with userId and email', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      const user = await service.register({ email: 'natalie@example.com', password: 'super-secret' });

      expect(events.publish).toHaveBeenCalledWith(
        EVENTS.USER_REGISTERED,
        expect.objectContaining({ userId: user.id, email: 'natalie@example.com' }),
      );
    });

    it('never returns the password hash', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      const user = await service.register({ email: 'natalie@example.com', password: 'super-secret' });

      expect(user).not.toHaveProperty('passwordHash');
      expect(user).toEqual(expect.objectContaining({ id: expect.any(String), email: 'natalie@example.com' }));
    });
  });

  describe('login', () => {
    it('returns a JWT with sub and email for valid credentials', async () => {
      const user = makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) });
      usersService.findByEmail.mockResolvedValue(user);

      const { accessToken } = await service.login({ email: 'natalie@example.com', password: 'super-secret' });

      const payload = await jwtService.verifyAsync<JwtPayload>(accessToken);
      expect(payload.sub).toBe(user.id);
      expect(payload.email).toBe(user.email);
    });

    it('throws UnauthorizedException for a wrong password', async () => {
      usersService.findByEmail.mockResolvedValue(
        makeUser({ passwordHash: await bcrypt.hash('super-secret', 4) }),
      );

      await expect(
        service.login({ email: 'natalie@example.com', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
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
});
