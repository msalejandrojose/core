-- AlterTable
ALTER TABLE `ai_agent` ADD COLUMN `audience` VARCHAR(32) NULL,
    ADD COLUMN `placements` VARCHAR(255) NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE `ai_conversation` ADD COLUMN `visitor_key` CHAR(64) NULL,
    MODIFY `user_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `wedding_assistant_draft` ADD COLUMN `audience` VARCHAR(32) NULL,
    MODIFY `user_id` CHAR(36) NULL,
    MODIFY `kind` ENUM('MESSAGE', 'REMINDER', 'APPOINTMENT', 'QUOTE', 'CONTACT') NOT NULL;

-- AlterTable
ALTER TABLE `wedding_notice` MODIFY `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP', 'APPOINTMENT') NOT NULL;

-- CreateTable
CREATE TABLE `wedding_agenda_hour` (
    `id` CHAR(36) NOT NULL,
    `venue_id` CHAR(36) NULL,
    `supplier_id` CHAR(36) NULL,
    `weekday` TINYINT NOT NULL,
    `start_minute` INTEGER NOT NULL,
    `end_minute` INTEGER NOT NULL,
    `slot_minutes` INTEGER NOT NULL DEFAULT 60,

    INDEX `wedding_agenda_hour_venue_id_idx`(`venue_id`),
    INDEX `wedding_agenda_hour_supplier_id_idx`(`supplier_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_appointment` (
    `id` CHAR(36) NOT NULL,
    `kind` ENUM('TASTING', 'VISIT') NOT NULL,
    `status` ENUM('REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `wedding_id` CHAR(36) NULL,
    `venue_id` CHAR(36) NULL,
    `supplier_id` CHAR(36) NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `people` INTEGER NULL,
    `slot_key` VARCHAR(80) NULL,
    `requested_by_id` CHAR(36) NULL,
    `contact_email` VARCHAR(255) NULL,
    `decided_by_id` CHAR(36) NULL,
    `decided_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_appointment_slot_key_key`(`slot_key`),
    INDEX `wedding_appointment_wedding_id_starts_at_idx`(`wedding_id`, `starts_at`),
    INDEX `wedding_appointment_venue_id_starts_at_idx`(`venue_id`, `starts_at`),
    INDEX `wedding_appointment_supplier_id_starts_at_idx`(`supplier_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `ai_conversation_visitor_key_key` ON `ai_conversation`(`visitor_key`);

-- AddForeignKey
ALTER TABLE `wedding_agenda_hour` ADD CONSTRAINT `wedding_agenda_hour_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_agenda_hour` ADD CONSTRAINT `wedding_agenda_hour_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_appointment` ADD CONSTRAINT `wedding_appointment_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_appointment` ADD CONSTRAINT `wedding_appointment_venue_id_fkey` FOREIGN KEY (`venue_id`) REFERENCES `wedding_venue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_appointment` ADD CONSTRAINT `wedding_appointment_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_appointment` ADD CONSTRAINT `wedding_appointment_requested_by_id_fkey` FOREIGN KEY (`requested_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_appointment` ADD CONSTRAINT `wedding_appointment_decided_by_id_fkey` FOREIGN KEY (`decided_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Los agentes que ya hay: quién los usa salía de su código.
UPDATE `ai_agent` SET `audience` = 'PLANNER', `placements` = 'assistant' WHERE `code` = 'unaly-organizador';
UPDATE `ai_agent` SET `audience` = 'VENUE', `placements` = 'assistant' WHERE `code` = 'unaly-finca';
UPDATE `ai_agent` SET `audience` = 'COUPLE', `placements` = 'assistant' WHERE `code` = 'unaly-novios';
