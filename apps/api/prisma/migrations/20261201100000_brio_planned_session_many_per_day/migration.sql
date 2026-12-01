-- Varios entrenos el mismo día: la clave única (usuario, día) pasa a ser un
-- índice normal y cada sesión lleva su orden dentro del día.
-- El índice nuevo va primero: la clave foránea de user_id necesita uno.
CREATE INDEX `brio_planned_session_user_id_day_idx` ON `brio_planned_session`(`user_id`, `day`);

ALTER TABLE `brio_planned_session` DROP INDEX `brio_planned_session_user_id_day_key`;

ALTER TABLE `brio_planned_session` ADD COLUMN `position` TINYINT NOT NULL DEFAULT 0;
