/**
 * The signed-in user, as read from the access token by AuthGuard and put on `req.user`.
 * A class rather than an interface so it can be the type of a decorated parameter
 * (`@CurrentUser() user: AuthUser`) under `emitDecoratorMetadata`.
 */
export class AuthUser {
  id!: string;
  role!: 'USER' | 'ADMIN' | 'GUEST';
}
