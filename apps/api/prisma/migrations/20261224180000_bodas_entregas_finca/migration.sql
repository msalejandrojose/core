-- Entregas a la finca: fecha límite, cuándo se entregó y foto de lo entregado.

-- CreateTable
CREATE TABLE `wedding_delivery` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `kind` ENUM('GUESTS', 'MENUS', 'ALLERGIES', 'TABLES') NOT NULL,
    `due_date` DATE NULL,
    `delivered_at` DATETIME(3) NULL,
    `delivered_by_id` CHAR(36) NULL,
    `snapshot` JSON NULL,
    `acknowledged_at` DATETIME(3) NULL,
    `acknowledged_by_id` CHAR(36) NULL,
    `change_notified_at` DATETIME(3) NULL,
    `notified_revision` VARCHAR(16) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_delivery_wedding_id_kind_key`(`wedding_id`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_delivery` ADD CONSTRAINT `wedding_delivery_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_delivery` ADD CONSTRAINT `wedding_delivery_delivered_by_id_fkey` FOREIGN KEY (`delivered_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_delivery` ADD CONSTRAINT `wedding_delivery_acknowledged_by_id_fkey` FOREIGN KEY (`acknowledged_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

