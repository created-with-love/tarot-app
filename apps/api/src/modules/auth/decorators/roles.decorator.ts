import { SetMetadata } from '@nestjs/common';
import type { AuthUser } from '../auth-user';

export const ROLES_KEY = 'roles';

/** Only users with one of these roles pass AuthGuard (checked against the DB, not the token). */
export const Roles = (...roles: AuthUser['role'][]) => SetMetadata(ROLES_KEY, roles);

export const AdminOnly = () => Roles('ADMIN');
