-- AlterTable
ALTER TABLE `wedding_legal_document` ADD COLUMN `effective_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `wedding_legal_document` ADD COLUMN `change_note` TEXT NULL;

-- CreateTable
CREATE TABLE `wedding_legal_notice` (
    `document_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `sent_at` DATETIME(3) NULL,

    INDEX `wedding_legal_notice_user_id_idx`(`user_id`),
    INDEX `wedding_legal_notice_sent_at_idx`(`sent_at`),
    PRIMARY KEY (`document_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_legal_notice` ADD CONSTRAINT `wedding_legal_notice_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `wedding_legal_document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_legal_notice` ADD CONSTRAINT `wedding_legal_notice_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
