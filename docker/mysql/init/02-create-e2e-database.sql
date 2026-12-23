-- Executed by the mysql image only when the data volume is empty. Volumes
-- older than this file get the same statements from scripts/e2e-server.ts.
-- No FLUSH PRIVILEGES: GRANT does not need it, and on a running server it
-- would make every app sign in from scratch.
CREATE DATABASE IF NOT EXISTS keyhaus_e2e
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON keyhaus_e2e.* TO 'keyhaus'@'%';
