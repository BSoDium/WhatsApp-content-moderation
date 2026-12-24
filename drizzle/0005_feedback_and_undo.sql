CREATE TABLE `corrections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`audit_log_id` integer NOT NULL,
	`contact_id` text NOT NULL,
	`kind` text NOT NULL,
	`note` text,
	`strike_reverted` integer DEFAULT 0 NOT NULL,
	`message_restored` text,
	`warning_withdrawn` text,
	`contact_unblocked` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `corrections_audit_log_idx` ON `corrections` (`audit_log_id`);--> statement-breakpoint
CREATE INDEX `corrections_contact_idx` ON `corrections` (`contact_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `audit_log` ADD `wa_message_id` text;--> statement-breakpoint
CREATE INDEX `audit_log_wa_message_idx` ON `audit_log` (`wa_message_id`);--> statement-breakpoint
ALTER TABLE `blocks` ADD `cause_audit_log_id` integer;--> statement-breakpoint
ALTER TABLE `strikes` ADD `reset_at` integer;