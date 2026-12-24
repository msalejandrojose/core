-- Equipo y permisos de bodas: personas del equipo organizador que llevan una
-- boda además del coordinador. Los roles y subsecciones de IAM los crea el
-- seed de bodas (seed-weddings.ts).

-- CreateTable
CREATE TABLE `wedding_team_member` (
    `wedding_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `wedding_team_member_user_id_idx`(`user_id`),
    PRIMARY KEY (`wedding_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_team_member` ADD CONSTRAINT `wedding_team_member_wedding_id_fkey` FOREIGN KEY (`wedding_id`) REFERENCES `wedding`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wedding_team_member` ADD CONSTRAINT `wedding_team_member_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
