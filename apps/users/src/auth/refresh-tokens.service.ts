import { readPositiveInt } from '@app/common';
import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import { RefreshToken } from './refresh-token.entity';

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * A revoked token seen again within this window is a race (two tabs refreshing with the same
 * cookie at once), not a theft: answer 409 without revoking the session. Not 401: the gateway
 * clears the cookies on 401, and the other tab has just set fresh ones.
 */
const REUSE_GRACE_MS = 10_000;

export interface RotatedToken {
  userId: string;
  refreshToken: string;
}

type RotateOutcome =
  | { kind: 'rotated'; rotated: RotatedToken }
  | { kind: 'reused'; token: RefreshToken }
  | { kind: 'raced' }
  | { kind: 'rejected' };

@Injectable()
export class RefreshTokensService {
  private readonly logger = new Logger(RefreshTokensService.name);
  private readonly ttlMs: number;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.ttlMs = readPositiveInt(config, 'REFRESH_TOKEN_TTL_SECONDS', 30 * 24 * 60 * 60) * 1000;
  }

  /** Starts a session (a new family) or continues one. Returns the token itself, shown only once. */
  async issue(
    userId: string,
    familyId: string = randomUUID(),
    manager: EntityManager = this.dataSource.manager,
  ): Promise<string> {
    // 256 random bits: unguessable, so no rate limit is needed on refresh.
    const token = randomBytes(32).toString('base64url');
    await manager.insert(RefreshToken, {
      id: randomUUID(),
      userId,
      familyId,
      tokenHash: hashOf(token),
      expiresAt: new Date(Date.now() + this.ttlMs),
    });
    return token;
  }

  /**
   * Exchanges a valid token for the next one of the same session. Every failure is a plain 401,
   * except a token rotated a moment ago by a parallel request: 409, the session is fine.
   */
  async rotate(token: string): Promise<RotatedToken> {
    const outcome = await this.dataSource.transaction(async (manager): Promise<RotateOutcome> => {
      const current = await manager.findOne(RefreshToken, {
        where: { tokenHash: hashOf(token) },
        // Two refreshes with the same token: the second waits and then sees it revoked.
        lock: { mode: 'pessimistic_write' },
      });
      if (!current) return { kind: 'rejected' };

      if (current.revokedAt) {
        if (Date.now() - current.revokedAt.getTime() < REUSE_GRACE_MS) {
          // Rotated a moment ago: the session goes on in its successor. Revoked by logout or a
          // theft: no live token is left, the session is over.
          return (await this.hasLiveToken(current.familyId, manager))
            ? { kind: 'raced' }
            : { kind: 'rejected' };
        }
        // An old token came back: someone kept a copy. End the session everywhere.
        // Committed before the 401 (a throw here would roll the revocation back).
        await this.revokeFamily(current.familyId, manager);
        return { kind: 'reused', token: current };
      }
      if (current.expiresAt.getTime() <= Date.now()) return { kind: 'rejected' };

      await manager.update(RefreshToken, { id: current.id }, { revokedAt: new Date() });
      const next = await this.issue(current.userId, current.familyId, manager);
      return { kind: 'rotated', rotated: { userId: current.userId, refreshToken: next } };
    });

    if (outcome.kind === 'rotated') return outcome.rotated;
    if (outcome.kind === 'raced') {
      throw new ConflictException('Session already refreshed by a parallel request');
    }
    if (outcome.kind === 'reused') {
      this.logger.warn(
        `Refresh token reuse for user ${outcome.token.userId}: session ${outcome.token.familyId} revoked`,
      );
    }
    throw new UnauthorizedException('Invalid refresh token');
  }

  /** Sign out: ends the session this token belongs to. Unknown tokens are ignored. */
  async revoke(token: string): Promise<void> {
    const current = await this.dataSource.manager.findOneBy(RefreshToken, {
      tokenHash: hashOf(token),
    });
    if (current) await this.revokeFamily(current.familyId);
  }

  private hasLiveToken(familyId: string, manager: EntityManager): Promise<boolean> {
    return manager.exists(RefreshToken, {
      where: { familyId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
    });
  }

  private async revokeFamily(familyId: string, manager = this.dataSource.manager): Promise<void> {
    await manager.update(
      RefreshToken,
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}
