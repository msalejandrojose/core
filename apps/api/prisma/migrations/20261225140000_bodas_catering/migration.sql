-- Catering con cuenta propia: quién entra, qué bodas lleva y qué ha visto.

-- AlterTable
ALTER TABLE `wedding` ADD COLUMN `caterer_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `wedding_thread` ADD COLUMN `caterer_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `wedding_message` MODIFY `author_role` ENUM('PLANNER', 'VENUE', 'COUPLE', 'CATERER') NOT NULL;

-- CreateTable
CREATE TABLE `wedding_supplier_member` (
    `supplier_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_supplier_member_user_id_idx`(`user_id`),
    PRIMARY KEY (`supplier_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_caterer_receipt` (
    `wedding_id` CHAR(36) NOT NULL,
    `supplier_id` CHAR(36) NOT NULL,
    `kind` ENUM('GUESTS', 'MENUS', 'ALLERGIES', 'TABLES') NOT NULL,
    `snapshot` JSON NULL,
    `seen_at` DATETIME(3) NULL,
    `seen_by_id` CHAR(36) NULL,
    `notified_at` DATETIME(3) NULL,
    `notified_revision` VARCHAR(16) NULL,

    PRIMARY KEY (`wedding_id`, `supplier_id`, `kind`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `wedding_caterer_id_idx` ON `wedding`(`caterer_id`);

-- CreateIndex
CREATE INDEX `wedding_thread_caterer_id_last_message_at_idx` ON `wedding_thread`(`caterer_id`, `last_message_at`);

-- AddForeignKey
ALTER TABLE `wedding` ADD CONSTRAINT `wedding_caterer_id_fkey` FOREIGN KEY (`caterer_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_thread` ADD CONSTRAINT `wedding_thread_caterer_id_fkey` FOREIGN KEY (`caterer_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_supplier_member` ADD CONSTRAINT `wedding_supplier_member_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_supplier_member` ADD CONSTRAINT `wedding_supplier_member_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_caterer_receipt` ADD CONSTRAINT `wedding_caterer_receipt_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_caterer_receipt` ADD CONSTRAINT `wedding_caterer_receipt_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_caterer_receipt` ADD CONSTRAINT `wedding_caterer_receipt_seen_by_id_fkey` FOREIGN KEY (`seen_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

