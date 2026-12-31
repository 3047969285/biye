CREATE TABLE IF NOT EXISTS eq_atlas_slot (
  device_id varchar(36) NOT NULL PRIMARY KEY,
  station varchar(100) NOT NULL,
  slot varchar(48) NOT NULL,
  UNIQUE KEY station_slot(station, slot),
  FOREIGN KEY (device_id) REFERENCES eq_device(device_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS eq_atlas_asset (
  device_id varchar(36) NOT NULL,
  kind varchar(8) NOT NULL,
  filename varchar(160) NOT NULL,
  revision char(36) NOT NULL,
  payload mediumblob NOT NULL,
  PRIMARY KEY (device_id, kind),
  FOREIGN KEY (device_id) REFERENCES eq_device(device_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
