import {
  AccessTokenResponse,
  EventPublisher,
  LoginDto,
  PublicUser,
  RegisterDto,
  UserRegisteredEvent,
} from '@app/common';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { compare, hash } from 'bcryptjs';
import { EVENTS } from '@app/common/constants/events';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly events: EventPublisher,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existingUser = await this.usersService.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    const passwordHash = await hash(dto.password, 10);
    const user = await this.usersService.create(normalizedEmail, passwordHash);

    await this.events.publish<UserRegisteredEvent>(EVENTS.USER_REGISTERED, {
      userId: user.id,
      email: user.email,
      occurredAt: new Date().toISOString(),
    });

    return UsersService.toPublic(user);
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
