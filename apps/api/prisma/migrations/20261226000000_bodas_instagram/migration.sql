-- AlterTable
ALTER TABLE `wedding_notice` MODIFY `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP', 'APPOINTMENT', 'GIFT', 'MUSIC', 'OFFER', 'INSTAGRAM') NOT NULL;

-- CreateTable
CREATE TABLE `instagram_account` (
    `id` CHAR(36) NOT NULL,
    `ig_user_id` VARCHAR(64) NOT NULL,
    `username` VARCHAR(64) NOT NULL,
    `access_token` TEXT NOT NULL,
    `token_expires_at` DATETIME(3) NOT NULL,
    `token_tried_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `app_secret` TEXT NOT NULL,
    `last_error` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `instagram_account_ig_user_id_key`(`ig_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `instagram_conversation` (
    `id` CHAR(36) NOT NULL,
    `contact_id` VARCHAR(64) NOT NULL,
    `username` VARCHAR(64) NULL,
    `name` VARCHAR(160) NULL,
    `status` ENUM('AGENT', 'WAITING', 'HUMAN') NOT NULL DEFAULT 'AGENT',
    `reason` VARCHAR(300) NULL,
    `unread` INTEGER NOT NULL DEFAULT 0,
    `inbound` INTEGER NOT NULL DEFAULT 0,
    `last_message_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `pending_since` DATETIME(3) NULL,
    `claimed_until` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `instagram_conversation_contact_id_key`(`contact_id`),
    INDEX `instagram_conversation_last_message_at_idx`(`last_message_at`),
    INDEX `instagram_conversation_pending_since_idx`(`pending_since`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `instagram_message` (
    `id` CHAR(36) NOT NULL,
    `conversation_id` CHAR(36) NOT NULL,
    `author` ENUM('CONTACT', 'AGENT', 'PERSON') NOT NULL,
    `kind` ENUM('DIRECT', 'COMMENT') NOT NULL DEFAULT 'DIRECT',
    `external_id` VARCHAR(255) NULL,
    `body` TEXT NOT NULL,
    `status` ENUM('RECEIVED', 'SENDING', 'SENT', 'FAILED') NOT NULL,
    `answered` BOOLEAN NOT NULL DEFAULT false,
    `sent_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `instagram_message_external_id_key`(`external_id`),
    INDEX `instagram_message_conversation_id_created_at_idx`(`conversation_id`, `created_at`),
    INDEX `instagram_message_status_sent_at_idx`(`status`, `sent_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `instagram_message` ADD CONSTRAINT `instagram_message_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `instagram_conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

