import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt ignores everything after 72 bytes
  password: string;
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

// Response shapes are classes, not interfaces: the OpenAPI plugin can only document classes.
export class PublicUser {
  id: string;
  email: string;
  createdAt: Date;
}

export class AccessTokenResponse {
  /** JWT, send as `Authorization: Bearer <token>`. Expires after JWT_EXPIRES_IN_SECONDS. */
  accessToken: string;
}
