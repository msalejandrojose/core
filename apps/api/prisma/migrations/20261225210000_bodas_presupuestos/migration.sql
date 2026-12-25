-- AlterTable
ALTER TABLE `wedding_menu` ADD COLUMN `min_guests` INTEGER NULL;

-- AlterTable
ALTER TABLE `wedding_notice` MODIFY `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP', 'APPOINTMENT', 'GIFT', 'OFFER') NOT NULL;

-- AlterTable
ALTER TABLE `wedding_venue_availability` ADD COLUMN `offer_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `wedding_venue_space` ADD COLUMN `price_cents` INTEGER NULL;

-- CreateTable
CREATE TABLE `wedding_venue_extra` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `price_cents` INTEGER NOT NULL,
    `per_guest` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,

    INDEX `wedding_venue_extra_venue_id_idx`(`venue_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_offer_terms` (
    `venue_id` CHAR(36) NOT NULL,
    `validity_days` INTEGER NOT NULL DEFAULT 21,
    `asks_signature` BOOLEAN NOT NULL DEFAULT false,
    `deposit_cents` INTEGER NULL,
    `cancellation_text` TEXT NULL,
    `payment_text` TEXT NULL,

    PRIMARY KEY (`venue_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_offer` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NOT NULL,
    `status` ENUM('DRAFT', 'SENT', 'SIGNED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `token` VARCHAR(64) NOT NULL,
    `couple_names` VARCHAR(160) NOT NULL,
    `contact_email` VARCHAR(255) NULL,
    `date` DATE NULL,
    `guests` INTEGER NOT NULL,
    `lines` JSON NOT NULL,
    `discount_cents` INTEGER NOT NULL DEFAULT 0,
    `total_cents` INTEGER NOT NULL,
    `valid_until` DATE NOT NULL,
    `asks_signature` BOOLEAN NOT NULL DEFAULT false,
    `holds_date` BOOLEAN NOT NULL DEFAULT false,
    `deposit_cents` INTEGER NULL,
    `cancellation_text` TEXT NULL,
    `payment_text` TEXT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `sent_at` DATETIME(3) NULL,
    `viewed_at` DATETIME(3) NULL,
    `interested_at` DATETIME(3) NULL,
    `signed_at` DATETIME(3) NULL,
    `signer_name` VARCHAR(160) NULL,
    `signer_id_number` VARCHAR(20) NULL,
    `signer_email` VARCHAR(255) NULL,
    `signer_ip` VARCHAR(45) NULL,
    `signer_user_agent` VARCHAR(500) NULL,
    `signed_file_id` CHAR(36) NULL,
    `signed_hash` CHAR(64) NULL,
    `deposit_paid_at` DATETIME(3) NULL,
    `told_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `wedding_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_venue_offer_token_key`(`token`),
    INDEX `wedding_venue_offer_venue_id_updated_at_idx`(`venue_id`, `updated_at`),
    INDEX `wedding_venue_offer_wedding_id_idx`(`wedding_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_offer_event` (
    `id` CHAR(36) NOT NULL,
    `offer_id` CHAR(36) NOT NULL,
    `kind` ENUM('CREATED', 'SENT', 'CHANGED', 'VIEWED', 'INTERESTED', 'MESSAGE', 'SIGNATURE_ASKED', 'SIGNED', 'DEPOSIT_PAID', 'ORGANIZATION_TOLD', 'WEDDING_CREATED', 'CANCELLED') NOT NULL,
    `text` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_venue_offer_event_offer_id_created_at_idx`(`offer_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_offer_code` (
    `offer_id` CHAR(36) NOT NULL,
    `revision` INTEGER NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `id_number` VARCHAR(20) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `code_hash` CHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `sends` INTEGER NOT NULL DEFAULT 1,
    `first_at` DATETIME(3) NOT NULL,
    `sent_at` DATETIME(3) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`offer_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_venue_availability` ADD CONSTRAINT `wedding_venue_availability_offer_id_fkey` FOREIGN KEY (`offer_id`) REFERENCES `wedding_venue_offer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_extra` ADD CONSTRAINT `wedding_venue_extra_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer_terms` ADD CONSTRAINT `wedding_venue_offer_terms_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer` ADD CONSTRAINT `wedding_venue_offer_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer` ADD CONSTRAINT `wedding_venue_offer_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer` ADD CONSTRAINT `wedding_venue_offer_signed_file_id_fkey` FOREIGN KEY (`signed_file_id`) REFERENCES `stored_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer_event` ADD CONSTRAINT `wedding_venue_offer_event_offer_id_fkey` FOREIGN KEY (`offer_id`) REFERENCES `wedding_venue_offer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_offer_code` ADD CONSTRAINT `wedding_venue_offer_code_offer_id_fkey` FOREIGN KEY (`offer_id`) REFERENCES `wedding_venue_offer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

