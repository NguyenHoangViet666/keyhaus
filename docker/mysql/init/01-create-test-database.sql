-- Executed by the mysql image only when the data volume is empty.
-- MYSQL_DATABASE (keyhaus) and MYSQL_USER (keyhaus) already exist at this point.
CREATE DATABASE IF NOT EXISTS keyhaus_test
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON keyhaus_test.* TO 'keyhaus'@'%';
FLUSH PRIVILEGES;
