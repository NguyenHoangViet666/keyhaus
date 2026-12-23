ALTER TABLE `orders` ADD `idempotency_key` varchar(64);--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_user_idempotency_unique` UNIQUE(`user_id`,`idempotency_key`);