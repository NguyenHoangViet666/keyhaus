ALTER TABLE `outbox_emails` ADD `attempts` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `outbox_emails` ADD `next_attempt_at` datetime(3);--> statement-breakpoint
ALTER TABLE `outbox_emails` ADD `expires_at` datetime(3);