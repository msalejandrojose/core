-- El día de la boda en directo: hora real y retraso de cada momento, registro de
-- lo que se va marcando y enlaces de proveedores (sin cuenta).

-- AlterTable
ALTER TABLE `wedding_timeline_item` ADD COLUMN `delay_min` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `finished_at` DATETIME(3) NULL,
    ADD COLUMN `started_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `wedding_day_event` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `type` ENUM('START', 'FINISH', 'REOPEN', 'DELAY', 'SUPPLIER_ARRIVED') NOT NULL,
    `item_id` CHAR(36) NULL,
    `supplier_id` CHAR(36) NULL,
    `user_id` CHAR(36) NULL,
    `label` VARCHAR(160) NOT NULL,
    `minutes` INTEGER NULL,
    `at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_day_event_wedding_id_at_idx`(`wedding_id`, `at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_day_link` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `supplier_id` CHAR(36) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `arrived_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_day_link_token_key`(`token`),
    UNIQUE INDEX `wedding_day_link_wedding_id_supplier_id_key`(`wedding_id`, `supplier_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_day_event` ADD CONSTRAINT `wedding_day_event_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_day_event` ADD CONSTRAINT `wedding_day_event_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `wedding_timeline_item`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_day_event` ADD CONSTRAINT `wedding_day_event_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_day_event` ADD CONSTRAINT `wedding_day_event_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_day_link` ADD CONSTRAINT `wedding_day_link_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_day_link` ADD CONSTRAINT `wedding_day_link_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `wedding_supplier`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

