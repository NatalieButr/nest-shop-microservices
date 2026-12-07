import { PublicUser } from '@app/common';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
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

  /** Pass `manager` (e.g. tx.manager from OutboxService.transaction) to save inside that transaction. */
  create(email: string, passwordHash: string, manager?: EntityManager): Promise<User> {
    const users = manager?.getRepository(User) ?? this.users;
    return users.save(users.create({ email, passwordHash }));
  }

  static toPublic(user: User): PublicUser {
    return { id: user.id, email: user.email, createdAt: user.createdAt };
  }
}
