UPDATE "usuarios" SET "rol" = 'CLIENT_ROLE' WHERE "rol" = 'PENSION_ROLE';

DELETE FROM "roles" WHERE "code" = 'PENSION_ROLE';
