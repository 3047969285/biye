-- Run after migration_atlas_assets.sql. Only explicitly selected revisions appear in the yard.
CREATE TABLE IF NOT EXISTS eq_atlas_display (
  device_id varchar(36) NOT NULL PRIMARY KEY,
  revision char(36) NOT NULL,
  FOREIGN KEY (device_id) REFERENCES eq_device(device_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
