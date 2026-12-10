-- CreateTable
CREATE TABLE `brio_exercise_note` (
    `user_id` CHAR(36) NOT NULL,
    `exercise_id` CHAR(36) NOT NULL,
    `note` VARCHAR(300) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `brio_exercise_note_exercise_id_idx`(`exercise_id`),
    PRIMARY KEY (`user_id`, `exercise_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `brio_exercise_note` ADD CONSTRAINT `brio_exercise_note_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `brio_exercise_note` ADD CONSTRAINT `brio_exercise_note_exercise_id_fkey` FOREIGN KEY (`exercise_id`) REFERENCES `brio_exercise`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
