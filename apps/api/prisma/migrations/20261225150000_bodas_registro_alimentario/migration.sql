-- Dieta, embarazo y alergia grave de cada invitado, como datos propios.

-- AlterTable
ALTER TABLE `wedding_guest` ADD COLUMN `diet` ENUM('VEGETARIAN', 'VEGAN', 'PESCATARIAN') NULL,
    ADD COLUMN `is_pregnant` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `severe_allergy` BOOLEAN NOT NULL DEFAULT false;
