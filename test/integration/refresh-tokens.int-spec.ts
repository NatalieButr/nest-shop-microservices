import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { RefreshTokenCleaner } from '../../apps/users/src/auth/refresh-token.cleaner';
import { RefreshToken } from '../../apps/users/src/auth/refresh-token.entity';
import { RefreshTokensService } from '../../apps/users/src/auth/refresh-tokens.service';
import { USERS_DATABASE } from '../../apps/users/src/database/database';
import { User } from '../../apps/users/src/users/user.entity';
import { createTestDatabase, TestDatabase } from './support/test-database';

/** Refresh token rotation, reuse detection and revocation on a real PostgreSQL. */
describe('RefreshTokensService (PostgreSQL)', () => {
  let db: TestDatabase;
  let service: RefreshTokensService;
  let userId: string;

  const rows = () =>
    db.dataSource.getRepository(RefreshToken).find({ order: { createdAt: 'ASC' } });
  const backdateRevocation = (seconds: number) =>
    db.dataSource.query(
      `UPDATE refresh_tokens SET revoked_at = revoked_at - make_interval(secs => $1) WHERE revoked_at IS NOT NULL`,
      [seconds],
    );

  beforeAll(async () => {
    db = await createTestDatabase(USERS_DATABASE);
    service = new RefreshTokensService(db.dataSource, new ConfigService({}));
  });

  beforeEach(async () => {
    await db.dataSource.query('TRUNCATE refresh_tokens, users CASCADE');
    userId = randomUUID();
    await db.dataSource
      .getRepository(User)
      .insert({ id: userId, email: `${userId}@example.com`, passwordHash: 'x' });
  });

  afterAll(() => db.drop());

  it('stores only a hash of the token, with a 30-day lifetime', async () => {
    const token = await service.issue(userId);

    const [row] = await rows();
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.tokenHash).not.toContain(token);
    const days = (row.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);
  });

  it('rotate: revokes the token and issues the next one in the same session', async () => {
    const first = await service.issue(userId);

    const { userId: owner, refreshToken: second } = await service.rotate(first);

    expect(owner).toBe(userId);
    expect(second).not.toBe(first);
    const [old, next] = await rows();
    expect(old.revokedAt).not.toBeNull();
    expect(next).toMatchObject({ familyId: old.familyId, revokedAt: null });
    await expect(service.rotate(second)).resolves.toMatchObject({ userId });
  });

  it('an old token used again (after the grace window) revokes the whole session', async () => {
    const first = await service.issue(userId);
    const { refreshToken: second } = await service.rotate(first);
    await backdateRevocation(60);

    await expect(service.rotate(first)).rejects.toBeInstanceOf(UnauthorizedException);

    expect((await rows()).every((row) => row.revokedAt)).toBe(true);
    await expect(service.rotate(second)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('two refreshes with the same token at once: one wins, the other gets 409, the session survives', async () => {
    const first = await service.issue(userId);

    const results = await Promise.allSettled([service.rotate(first), service.rotate(first)]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    const loser = results.find((result) => result.status === 'rejected')!;
    // Not 401: the gateway would clear the cookies the winner has just set.
    expect(loser.reason).toBeInstanceOf(ConflictException);
    const winner = results.find((result) => result.status === 'fulfilled')!;
    await expect(service.rotate(winner.value.refreshToken)).resolves.toMatchObject({ userId });
  });

  it('rejects unknown and expired tokens', async () => {
    await expect(service.rotate('made-up')).rejects.toBeInstanceOf(UnauthorizedException);

    const token = await service.issue(userId);
    await db.dataSource.query(`UPDATE refresh_tokens SET expires_at = now() - interval '1 second'`);
    await expect(service.rotate(token)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('revoke ends the session: every token of the family, not other sessions', async () => {
    const phone = await service.issue(userId);
    const { refreshToken: rotated } = await service.rotate(phone);
    const laptop = await service.issue(userId);

    await service.revoke(rotated);

    await expect(service.rotate(rotated)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.rotate(laptop)).resolves.toMatchObject({ userId });
  });

  it('deleting the user deletes their tokens', async () => {
    await service.issue(userId);

    await db.dataSource.getRepository(User).delete({ id: userId });

    expect(await rows()).toEqual([]);
  });

  it('cleanup deletes expired tokens in batches and keeps live and revoked-but-valid ones', async () => {
    const live = await service.issue(userId);
    const { refreshToken: rotated } = await service.rotate(live); // `live` is now revoked, not expired
    for (let i = 0; i < 5; i++) await service.issue(userId);
    await db.dataSource.query(
      `UPDATE refresh_tokens SET expires_at = now() - interval '1 day'
       WHERE id IN (SELECT id FROM refresh_tokens ORDER BY created_at DESC LIMIT 5)`,
    );
    const cleaner = new RefreshTokenCleaner(
      db.dataSource,
      new ConfigService({ REFRESH_TOKEN_CLEANUP_BATCH_SIZE: 2 }),
    );

    expect(await cleaner.purge(new Date())).toBe(5);

    expect(await rows()).toHaveLength(2);
    await expect(service.rotate(rotated)).resolves.toMatchObject({ userId });
  });
});
