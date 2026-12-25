-- Lista de regalos: la montan los novios y los invitados aportan desde la web.

-- AlterTable
ALTER TABLE `wedding_notice` MODIFY `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP', 'APPOINTMENT', 'GIFT') NOT NULL;

-- CreateTable
CREATE TABLE `wedding_gift_list` (
    `wedding_id` CHAR(36) NOT NULL,
    `intro` VARCHAR(1000) NULL,
    `account_holder` VARCHAR(160) NULL,
    `iban` VARCHAR(34) NULL,
    `bizum_phone` VARCHAR(30) NULL,
    `accepts_bizum` BOOLEAN NOT NULL DEFAULT false,
    `show_progress` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_gift` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `kind` ENUM('MONEY', 'THING') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `note` VARCHAR(300) NULL,
    `price_cents` INTEGER NULL,
    `shop_url` VARCHAR(1000) NULL,
    `photo_key` VARCHAR(255) NULL,
    `thumb_key` VARCHAR(255) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wedding_gift_wedding_id_sort_order_idx`(`wedding_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_gift_contribution` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `gift_id` CHAR(36) NOT NULL,
    `group_id` CHAR(36) NULL,
    `guest_id` CHAR(36) NULL,
    `from_name` VARCHAR(120) NOT NULL,
    `message` VARCHAR(1000) NULL,
    `amount_cents` INTEGER NULL,
    `method` ENUM('TRANSFER', 'BIZUM') NULL,
    `received_at` DATETIME(3) NULL,
    `asked_at` DATETIME(3) NULL,
    `thanked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_gift_contribution_wedding_id_created_at_idx`(`wedding_id`, `created_at`),
    INDEX `wedding_gift_contribution_gift_id_idx`(`gift_id`),
    INDEX `wedding_gift_contribution_group_id_idx`(`group_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_gift_list` ADD CONSTRAINT `wedding_gift_list_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_gift` ADD CONSTRAINT `wedding_gift_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_gift_contribution` ADD CONSTRAINT `wedding_gift_contribution_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_gift_contribution` ADD CONSTRAINT `wedding_gift_contribution_gift_id_fkey` FOREIGN KEY (`gift_id`) REFERENCES `wedding_gift`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_gift_contribution` ADD CONSTRAINT `wedding_gift_contribution_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `wedding_guest_group`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

