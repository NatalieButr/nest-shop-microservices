import {
  EVENTS,
  LoginDto,
  OutboxService,
  PublicUser,
  RefreshTokenDto,
  RegisterDto,
  SessionTokens,
  UserRegisteredEvent,
} from '@app/common';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { RefreshTokensService } from './refresh-tokens.service';
import { compare, hash } from 'bcryptjs';
import { QueryFailedError } from 'typeorm';

/**
 * A bcrypt hash (same cost as real ones) of a random password nobody knows. Login compares against it
 * when the email is unknown, so both failures take the same time and the timing doesn't reveal
 * which emails are registered.
 */
const TIMING_DUMMY_HASH = '$2b$10$hZegdThizppSKK3KS6myaewbivnYVhbGv9YM1YqVUTgJ69yyh2TUW';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly outbox: OutboxService,
    private readonly refreshTokens: RefreshTokensService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existingUser = await this.usersService.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const passwordHash = await hash(dto.password, 10);

    try {
      const user = await this.outbox.transaction(async (tx) => {
        const created = await this.usersService.create(normalizedEmail, passwordHash, tx.manager);

        await tx.publish<UserRegisteredEvent>(EVENTS.USER_REGISTERED, {
          userId: created.id,
          email: created.email,
          occurredAt: new Date().toISOString(),
        });

        return created;
      });

      return UsersService.toPublic(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('User with this email already exists');
      }

      throw error;
    }
  }

  /** Starts a session: a short-lived access JWT and a refresh token (a new session family). */
  async login(dto: LoginDto): Promise<SessionTokens> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.usersService.findByEmail(normalizedEmail);

    const passwordMatches = await compare(dto.password, user?.passwordHash ?? TIMING_DUMMY_HASH);

    if (user && passwordMatches) {
      return {
        accessToken: await this.signAccessToken(user),
        refreshToken: await this.refreshTokens.issue(user.id),
      };
    }

    throw new UnauthorizedException('Invalid Credentials');
  }

  /** Rotates the refresh token and signs a new access JWT. Any problem is a 401. */
  async refresh(dto: RefreshTokenDto): Promise<SessionTokens> {
    const { userId, refreshToken } = await this.refreshTokens.rotate(dto.refreshToken);
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('Invalid refresh token');

    return { accessToken: await this.signAccessToken(user), refreshToken };
  }

  /** Ends the session of this refresh token (its access JWT expires on its own, minutes later). */
  logout(dto: RefreshTokenDto): Promise<void> {
    return this.refreshTokens.revoke(dto.refreshToken);
  }

  private signAccessToken(user: User): Promise<string> {
    return this.jwtService.signAsync({ sub: user.id, email: user.email });
  }
}
