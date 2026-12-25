-- CreateTable
CREATE TABLE `wedding_onboarding` (
    `user_id` CHAR(36) NOT NULL,
    `view` ENUM('PLANNER', 'VENUE', 'CATERER', 'COUPLE') NOT NULL,
    `scope_id` VARCHAR(36) NOT NULL,
    `seen` JSON NOT NULL,
    `skipped` JSON NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `hidden_at` DATETIME(3) NULL,
    `closed_at` DATETIME(3) NULL,

    INDEX `wedding_onboarding_view_scope_id_idx`(`view`, `scope_id`),
    PRIMARY KEY (`user_id`, `view`, `scope_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wedding_onboarding` ADD CONSTRAINT `wedding_onboarding_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
