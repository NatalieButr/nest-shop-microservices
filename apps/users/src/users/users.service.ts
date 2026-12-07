import { PublicUser } from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  create(email: string, passwordHash: string): Promise<User> {
    return this.users.save(this.users.create({ email, passwordHash }));
  }

  static toPublic(user: User): PublicUser {
    return { id: user.id, email: user.email, createdAt: user.createdAt };
  }
}
