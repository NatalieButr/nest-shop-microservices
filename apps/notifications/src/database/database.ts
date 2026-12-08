import { ProcessedEvent, ServiceDatabase } from '@app/common';
import { UserContact } from '../contacts/user-contact.entity';
import { Init1796672569813 } from './migrations/1796672569813-Init';

/** Add new entities and every new migration class here (see CLAUDE.md, "Migrations"). */
export const NOTIFICATIONS_DATABASE: ServiceDatabase = {
  nameEnv: 'NOTIFICATIONS_DB',
  defaultName: 'notifications_db',
  entities: [UserContact, ProcessedEvent],
  migrations: [Init1796672569813],
};
