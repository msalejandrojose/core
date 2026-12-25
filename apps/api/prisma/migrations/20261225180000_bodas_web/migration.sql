-- Web de cada boda, con cuentas de invitado.

-- CreateTable
CREATE TABLE `wedding_site` (
    `wedding_id` CHAR(36) NOT NULL,
    `published_at` DATETIME(3) NULL,
    `access` ENUM('ANYONE', 'GUESTS') NOT NULL DEFAULT 'ANYONE',
    `style` ENUM('PLUM', 'OLIVE', 'NIGHT') NOT NULL DEFAULT 'PLUM',
    `cover_key` VARCHAR(255) NULL,
    `venue_text` TEXT NULL,
    `show_schedule` BOOLEAN NOT NULL DEFAULT true,
    `show_venue` BOOLEAN NOT NULL DEFAULT true,
    `show_dishes` BOOLEAN NOT NULL DEFAULT true,
    `show_photos` BOOLEAN NOT NULL DEFAULT true,
    `show_info` BOOLEAN NOT NULL DEFAULT true,
    `guests_pick_menu` BOOLEAN NOT NULL DEFAULT false,
    `menu_deadline` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_site_photo` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `thumb_key` VARCHAR(255) NOT NULL,
    `caption` VARCHAR(160) NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_site_photo_wedding_id_sort_order_idx`(`wedding_id`, `sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_guest_account` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `guest_id` CHAR(36) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `reset_token_hash` CHAR(64) NULL,
    `reset_expires_at` DATETIME(3) NULL,
    `last_login_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `wedding_guest_account_guest_id_key`(`guest_id`),
    UNIQUE INDEX `wedding_guest_account_reset_token_hash_key`(`reset_token_hash`),
    UNIQUE INDEX `wedding_guest_account_wedding_id_email_key`(`wedding_id`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_guest_session` (
    `id` CHAR(36) NOT NULL,
    `account_id` CHAR(36) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_guest_session_token_hash_key`(`token_hash`),
    INDEX `wedding_guest_session_account_id_idx`(`account_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_site` ADD CONSTRAINT `wedding_site_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_site_photo` ADD CONSTRAINT `wedding_site_photo_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_account` ADD CONSTRAINT `wedding_guest_account_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_account` ADD CONSTRAINT `wedding_guest_account_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_guest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_guest_session` ADD CONSTRAINT `wedding_guest_session_account_id_fkey` FOREIGN KEY (`account_id`) REFERENCES `wedding_guest_account`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

