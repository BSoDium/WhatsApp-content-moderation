ALTER TABLE `audit_log` ADD `wa_message_id` text;--> statement-breakpoint
CREATE INDEX `audit_log_wa_message_idx` ON `audit_log` (`wa_message_id`);