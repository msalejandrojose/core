-- Un cambio por sentencia: TiDB no admite varios en el mismo ALTER TABLE.

-- AlterTable
ALTER TABLE `wedding_budget_version` ADD COLUMN `guests` INTEGER NULL;
ALTER TABLE `wedding_budget_version` ADD COLUMN `left_out` JSON NULL;

-- AlterTable
ALTER TABLE `wedding_quote` ADD COLUMN `details` JSON NULL;
ALTER TABLE `wedding_quote` ADD COLUMN `guest_pricing` JSON NULL;

-- CreateTable
CREATE TABLE `wedding_quote_reading` (
    `id` CHAR(36) NOT NULL,
    `budget_item_id` CHAR(36) NOT NULL,
    `file_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `status` ENUM('QUEUED', 'READING', 'READ', 'FAILED', 'DONE') NOT NULL DEFAULT 'QUEUED',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `problem` VARCHAR(16) NULL,
    `details` JSON NULL,
    `started_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_quote_reading_budget_item_id_idx`(`budget_item_id`),
    INDEX `wedding_quote_reading_file_id_idx`(`file_id`),
    INDEX `wedding_quote_reading_user_id_idx`(`user_id`),
    INDEX `wedding_quote_reading_status_created_at_idx`(`status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_quote_reading` ADD CONSTRAINT `wedding_quote_reading_budget_item_id_fkey` FOREIGN KEY (`budget_item_id`) REFERENCES `wedding_budget_item`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote_reading` ADD CONSTRAINT `wedding_quote_reading_file_id_fkey` FOREIGN KEY (`file_id`) REFERENCES `stored_file`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_quote_reading` ADD CONSTRAINT `wedding_quote_reading_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
