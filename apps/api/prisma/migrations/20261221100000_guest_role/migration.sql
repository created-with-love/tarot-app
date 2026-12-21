-- Visitors trying the app without an account (see the Role enum in schema.prisma).
ALTER TYPE "Role" ADD VALUE 'GUEST';
