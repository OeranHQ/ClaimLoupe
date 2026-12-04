CREATE TABLE `assignments` (
	`participant` text NOT NULL,
	`position` integer NOT NULL,
	`case_id` text NOT NULL,
	`condition` text NOT NULL,
	`snapshot` text NOT NULL,
	`evidence_hash` text NOT NULL,
	`origin` text NOT NULL,
	`truth` integer NOT NULL,
	`split` text NOT NULL,
	`checker_response` text NOT NULL,
	`status` text DEFAULT 'assigned' NOT NULL,
	`first_display_at` integer,
	`decided_at` integer,
	`response` text,
	`confidence` integer,
	`elapsed_ms` integer,
	FOREIGN KEY (`participant`) REFERENCES `participants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assignments_participant_case_id_unique` ON `assignments` (`participant`,`case_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `assignments_participant_position_unique` ON `assignments` (`participant`,`position`);--> statement-breakpoint
CREATE TABLE `participants` (
	`id` text PRIMARY KEY NOT NULL,
	`session` text,
	`withdrawal_code` text,
	`consent_version` text NOT NULL,
	`consent_at` integer,
	`practice_response` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `participants_session_unique` ON `participants` (`session`);--> statement-breakpoint
CREATE UNIQUE INDEX `participants_withdrawal_code_unique` ON `participants` (`withdrawal_code`);--> statement-breakpoint
CREATE TABLE `study_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`next_number` integer DEFAULT 0 NOT NULL,
	`closed` integer DEFAULT 0 NOT NULL
);
