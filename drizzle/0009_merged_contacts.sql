CREATE TABLE `contact_links` (
	`contact_id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`merged_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `contact_links_person_idx` ON `contact_links` (`person_id`);--> statement-breakpoint
ALTER TABLE `audit_log` ADD `chat_id` text;