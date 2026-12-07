/**
 * The gateway verifies the JWT and forwards the user id to internal services in this header.
 * Services trust it because they are reachable only from the internal network, never directly by clients.
 */
export const USER_ID_HEADER = 'x-user-id';
