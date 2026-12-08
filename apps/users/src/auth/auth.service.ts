import {
  AccessTokenResponse,
  LoginDto,
  OutboxService,
  PublicUser,
  RegisterDto,
  UserRegisteredEvent,
} from '@app/common';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { compare, hash } from 'bcryptjs';
import { EVENTS } from '@app/common/constants/events';
import { QueryFailedError } from 'typeorm';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError && (error.driverError as { code?: string }).code === '23505';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly outbox: OutboxService,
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

  async login(dto: LoginDto): Promise<AccessTokenResponse> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.usersService.findByEmail(normalizedEmail);

    if (user && (await compare(dto.password, user.passwordHash))) {
      const accessToken = await this.jwtService.signAsync({ sub: user.id, email: user.email });

      return { accessToken };
    }

    throw new UnauthorizedException('Invalid Credentials');
  }
}
