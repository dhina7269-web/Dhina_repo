CREATE TABLE `categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(200) NOT NULL,
	`page` varchar(255),
	`description` text,
	`position` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `enquiries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('quote','contact','job') NOT NULL,
	`source` enum('website','indiamart') NOT NULL DEFAULT 'website',
	`externalId` varchar(64),
	`name` varchar(160) NOT NULL,
	`email` varchar(320),
	`phone` varchar(40),
	`company` varchar(200),
	`product` varchar(300),
	`position` varchar(200),
	`message` text,
	`fileKey` varchar(200),
	`fileName` varchar(255),
	`fileType` varchar(120),
	`fileSize` int,
	`status` enum('new','contacted','closed','spam') NOT NULL DEFAULT 'new',
	`notes` text,
	`pageUrl` varchar(500),
	`ip` varchar(64),
	`userAgent` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `enquiries_id` PRIMARY KEY(`id`),
	CONSTRAINT `enquiries_externalId_unique` UNIQUE(`externalId`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int AUTO_INCREMENT NOT NULL,
	`categoryId` int NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`name` varchar(300) NOT NULL,
	`url` varchar(500),
	`price` varchar(40),
	`unit` varchar(40),
	`specs` json NOT NULL,
	`description` json NOT NULL,
	`extraTables` json NOT NULL,
	`additional` json NOT NULL,
	`images` json NOT NULL,
	`youtube` json NOT NULL,
	`brochure` varchar(500),
	`mainImage` varchar(255),
	`hidden` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`userId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp NOT NULL,
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	`userAgent` varchar(255),
	`ip` varchar(64),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(120) NOT NULL,
	`passwordHash` varchar(255) NOT NULL,
	`role` enum('admin','staff') NOT NULL DEFAULT 'staff',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`lastSignedIn` timestamp,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `enquiries_created_idx` ON `enquiries` (`createdAt`);--> statement-breakpoint
CREATE INDEX `enquiries_status_idx` ON `enquiries` (`status`);--> statement-breakpoint
CREATE INDEX `enquiries_kind_idx` ON `enquiries` (`kind`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`categoryId`,`position`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`userId`);