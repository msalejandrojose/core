-- Álbum de fotos de los invitados.

-- CreateTable
CREATE TABLE `wedding_album` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `token` VARCHAR(64) NOT NULL,
    `accepts_photos` BOOLEAN NOT NULL DEFAULT true,
    `review_first` BOOLEAN NOT NULL DEFAULT false,
    `guests_see_all` BOOLEAN NOT NULL DEFAULT true,
    `planner_access_at` DATETIME(3) NULL,
    `review_notice_at` DATETIME(3) NULL,
    `month_notice_at` DATETIME(3) NULL,
    `week_notice_at` DATETIME(3) NULL,
    `purged_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    UNIQUE INDEX `wedding_album_wedding_id_key`(`wedding_id`),
    UNIQUE INDEX `wedding_album_token_key`(`token`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_album_guest` (
    `id` CHAR(36) NOT NULL,
    `album_id` CHAR(36) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `key_hash` CHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_album_guest_key_hash_key`(`key_hash`),
    INDEX `wedding_album_guest_album_id_idx`(`album_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_album_photo` (
    `id` CHAR(36) NOT NULL,
    `album_id` CHAR(36) NOT NULL,
    `guest_id` CHAR(36) NOT NULL,
    `client_id` CHAR(36) NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `thumb_key` VARCHAR(255) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `status` ENUM('VISIBLE', 'PENDING', 'REPORTED', 'HIDDEN') NOT NULL DEFAULT 'VISIBLE',
    `favorite` BOOLEAN NOT NULL DEFAULT false,
    `reported_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_album_photo_album_id_status_created_at_idx`(`album_id`, `status`, `created_at`),
    INDEX `wedding_album_photo_guest_id_created_at_idx`(`guest_id`, `created_at`),
    UNIQUE INDEX `wedding_album_photo_guest_id_client_id_key`(`guest_id`, `client_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_album` ADD CONSTRAINT `wedding_album_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_album_guest` ADD CONSTRAINT `wedding_album_guest_album_id_fkey` FOREIGN KEY (`album_id`) REFERENCES `wedding_album`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_album_photo` ADD CONSTRAINT `wedding_album_photo_album_id_fkey` FOREIGN KEY (`album_id`) REFERENCES `wedding_album`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_album_photo` ADD CONSTRAINT `wedding_album_photo_guest_id_fkey` FOREIGN KEY (`guest_id`) REFERENCES `wedding_album_guest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
