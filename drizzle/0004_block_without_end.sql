PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_blocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`contact_id` text NOT NULL,
	`blocked_at` integer NOT NULL,
	`unblock_at` integer,
	`unblocked_at` integer
);
--> statement-breakpoint
INSERT INTO `__new_blocks`("id", "contact_id", "blocked_at", "unblock_at", "unblocked_at") SELECT "id", "contact_id", "blocked_at", "unblock_at", "unblocked_at" FROM `blocks`;--> statement-breakpoint
DROP TABLE `blocks`;--> statement-breakpoint
ALTER TABLE `__new_blocks` RENAME TO `blocks`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `blocks_pending_idx` ON `blocks` (`contact_id`,`unblocked_at`);--> statement-breakpoint
CREATE INDEX `blocks_expiry_idx` ON `blocks` (`unblocked_at`,`unblock_at`);