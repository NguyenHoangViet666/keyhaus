-- Custom migration: drizzle-kit cannot declare FULLTEXT indexes (PLAN 5.2, 6.12).
-- `search_text` is already accent-free and lowercase, so the default parser is enough.
CREATE FULLTEXT INDEX `products_search_text_fulltext` ON `products` (`search_text`);
