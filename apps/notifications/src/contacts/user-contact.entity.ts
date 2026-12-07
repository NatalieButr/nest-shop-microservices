import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * Local projection of users-service data, built from user.registered events.
 * Notifications never calls users-service: it keeps only what it needs to send emails.
 */
@Entity('user_contacts')
export class UserContact {
  @PrimaryColumn('uuid', { name: 'user_id' })
  userId: string;

  @Column()
  email: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
