import { LoginDto, RegisterDto } from '@app/common';
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { UsersClient } from '../users/users.client';

@Controller('auth')
export class AuthController {
  constructor(private readonly users: UsersClient) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.users.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.users.login(dto);
  }
}
