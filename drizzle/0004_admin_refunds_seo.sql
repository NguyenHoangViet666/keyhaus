ALTER TABLE `products` ADD `seo_title` varchar(120);--> statement-breakpoint
ALTER TABLE `products` ADD `seo_description` varchar(300);--> statement-breakpoint
ALTER TABLE `payments` ADD `refunded_at` datetime(3);--> statement-breakpoint
ALTER TABLE `payments` ADD `refunded_by` bigint unsigned;--> statement-breakpoint
ALTER TABLE `payments` ADD CONSTRAINT `payments_refunded_by_users_id_fk` FOREIGN KEY (`refunded_by`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;