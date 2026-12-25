-- Historial de cambios de cada boda, avisos por persona con sus preferencias y
-- aviso fijado de la finca para los novios.

-- CreateTable
CREATE TABLE `wedding_change` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `actor_name` VARCHAR(200) NOT NULL,
    `role` ENUM('PLANNER', 'VENUE', 'CATERING', 'COUPLE', 'GUEST') NOT NULL,
    `section` ENUM('WEDDING', 'GUESTS', 'DIET', 'MENUS', 'SEATING', 'DELIVERIES', 'ACCESS') NOT NULL,
    `kind` ENUM('CHANGE', 'DELIVERY', 'DOWNLOAD') NOT NULL DEFAULT 'CHANGE',
    `action` VARCHAR(500) NOT NULL,
    `before` VARCHAR(500) NULL,
    `after` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_change_wedding_id_created_at_idx`(`wedding_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_notice` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NULL,
    `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP') NOT NULL,
    `audience` ENUM('PLANNER', 'VENUE', 'COUPLE', 'CATERER') NOT NULL,
    `notice_key` VARCHAR(120) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `path` VARCHAR(200) NOT NULL,
    `important` BOOLEAN NOT NULL DEFAULT false,
    `revision` VARCHAR(16) NULL,
    `in_app` BOOLEAN NOT NULL DEFAULT true,
    `read_at` DATETIME(3) NULL,
    `email_status` ENUM('NONE', 'PENDING', 'SENT') NOT NULL DEFAULT 'NONE',
    `emailed_at` DATETIME(3) NULL,
    `happened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_notice_user_id_happened_at_idx`(`user_id`, `happened_at`),
    INDEX `wedding_notice_email_status_happened_at_idx`(`email_status`, `happened_at`),
    UNIQUE INDEX `wedding_notice_user_id_notice_key_key`(`user_id`, `notice_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_notice_preference` (
    `user_id` CHAR(36) NOT NULL,
    `topics` JSON NOT NULL,
    `deadline_lead` ENUM('SEVEN_AND_TWO', 'TWO', 'SAME_DAY') NOT NULL DEFAULT 'SEVEN_AND_TWO',
    `email_mode` ENUM('NOW', 'DAILY') NOT NULL DEFAULT 'NOW',
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_venue_note` (
    `wedding_id` CHAR(36) NOT NULL,
    `body` VARCHAR(1000) NOT NULL,
    `author_id` CHAR(36) NULL,
    `published_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `wedding_delivery` ADD COLUMN `first_delivered_at` DATETIME(3) NULL;

-- De lo ya entregado, lo más parecido que se sabe a su primera entrega.
UPDATE `wedding_delivery`
SET `first_delivered_at` = COALESCE(`delivered_at`, `updated_at`)
WHERE `snapshot` IS NOT NULL;

-- AddForeignKey
ALTER TABLE `wedding_change` ADD CONSTRAINT `wedding_change_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_change` ADD CONSTRAINT `wedding_change_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_notice` ADD CONSTRAINT `wedding_notice_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_notice` ADD CONSTRAINT `wedding_notice_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_notice_preference` ADD CONSTRAINT `wedding_notice_preference_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_note` ADD CONSTRAINT `wedding_venue_note_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_venue_note` ADD CONSTRAINT `wedding_venue_note_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

