-- Música de la boda: peticiones de los invitados, momentos y lista para el DJ.

-- AlterTable
ALTER TABLE `wedding_day_link` ADD COLUMN `opened_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `wedding_notice` MODIFY `topic` ENUM('DELIVERED', 'CHANGED', 'DEADLINE', 'MESSAGE', 'VENUE_NOTE', 'PAYMENT', 'RSVP', 'APPOINTMENT', 'GIFT', 'MUSIC', 'OFFER') NOT NULL;

-- CreateTable
CREATE TABLE `wedding_music` (
    `wedding_id` CHAR(36) NOT NULL,
    `dj_note` VARCHAR(1000) NULL,
    `banned` JSON NULL,
    `deadline_days` INTEGER NOT NULL DEFAULT 4,
    `guests_can_ask` BOOLEAN NOT NULL DEFAULT true,
    `show_requests` BOOLEAN NOT NULL DEFAULT true,
    `open_at_party` BOOLEAN NOT NULL DEFAULT false,
    `reminded_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`wedding_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_song` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `artist` VARCHAR(120) NULL,
    `song_key` VARCHAR(255) NOT NULL,
    `must_play` BOOLEAN NOT NULL DEFAULT false,
    `removed_at` DATETIME(3) NULL,
    `played_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_song_wedding_id_song_key_key`(`wedding_id`, `song_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_song_vote` (
    `song_id` CHAR(36) NOT NULL,
    `group_id` CHAR(36) NOT NULL,
    `guest_id` CHAR(36) NULL,
    `asked` BOOLEAN NOT NULL DEFAULT false,
    `note` VARCHAR(300) NULL,
    `live` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_song_vote_group_id_idx`(`group_id`),
    PRIMARY KEY (`song_id`, `group_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wedding_music_moment` (
    `id` CHAR(36) NOT NULL,
    `wedding_id` CHAR(36) NOT NULL,
    `code` ENUM('CEREMONY', 'BANQUET', 'CAKE', 'FIRST_DANCE', 'LAST_SONG') NULL,
    `name` VARCHAR(120) NULL,
    `timeline_item_id` CHAR(36) NULL,
    `song` VARCHAR(200) NULL,
    `tip` VARCHAR(300) NULL,
    `hidden` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wedding_music_moment_wedding_id_code_key`(`wedding_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_music` ADD CONSTRAINT `wedding_music_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_song` ADD CONSTRAINT `wedding_song_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_song_vote` ADD CONSTRAINT `wedding_song_vote_song_id_fkey` FOREIGN KEY (`song_id`) REFERENCES `wedding_song`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_song_vote` ADD CONSTRAINT `wedding_song_vote_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `wedding_guest_group`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_music_moment` ADD CONSTRAINT `wedding_music_moment_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_music_moment` ADD CONSTRAINT `wedding_music_moment_timeline_item_id_fkey` FOREIGN KEY (`timeline_item_id`) REFERENCES `wedding_timeline_item`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

