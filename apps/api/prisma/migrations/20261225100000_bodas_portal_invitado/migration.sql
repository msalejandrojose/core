-- Portal del invitado: qué se enseña en el enlace, además de confirmar.

-- AlterTable
ALTER TABLE `wedding_guest_group` ADD COLUMN `details_sent_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `wedding_guest_portal` (
    `wedding_id` CHAR(36) NOT NULL,
    `show_menu` BOOLEAN NOT NULL DEFAULT false,
    `show_tables` BOOLEAN NOT NULL DEFAULT false,
    `dress_code` TEXT NULL,
    `transport` TEXT NULL,
    `lodging` TEXT NULL,
    `gifts` TEXT NULL,
    `other` TEXT NULL,
    `contact_name` VARCHAR(160) NULL,
    `contact_phone` VARCHAR(30) NULL,
    `preview_token` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_guest_portal_preview_token_key`(`preview_token`),
    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_guest_portal` ADD CONSTRAINT `wedding_guest_portal_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
