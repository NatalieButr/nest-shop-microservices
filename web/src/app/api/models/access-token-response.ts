export interface AccessTokenResponse {
  /**
   * JWT, send as `Authorization: Bearer <token>`. Expires after JWT_EXPIRES_IN_SECONDS (15 min).
   */
  accessToken: string;
}
