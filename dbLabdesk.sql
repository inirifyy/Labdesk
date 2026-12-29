-- LabDesk: fictional sample records for local learning. Import once in phpMyAdmin.
CREATE DATABASE IF NOT EXISTS labdesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE labdesk;
SET time_zone = '+08:00';

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(80) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS equipment (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(16) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  category VARCHAR(40) NOT NULL,
  total_qty INT UNSIGNED NOT NULL,
  location VARCHAR(80) NOT NULL,
  notes VARCHAR(250) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CHECK (total_qty >= 1)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loans (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  equipment_id INT UNSIGNED NOT NULL,
  borrower VARCHAR(100) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  loan_date DATE NOT NULL,
  due_date DATE NOT NULL,
  returned_at DATETIME NULL,
  purpose VARCHAR(250) NOT NULL DEFAULT '',
  FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE RESTRICT,
  INDEX idx_equipment_return (equipment_id, returned_at),
  CHECK (quantity >= 1),
  CHECK (due_date >= loan_date)
) ENGINE=InnoDB;

-- Demo login: admin / Labdesk123! (local testing only; never publish default credentials).
INSERT IGNORE INTO users (id,username,password_hash,display_name) VALUES
(1,'admin','$2y$12$BtyN9HnkQe8ecRSHLDuB8.jiaP3OYJxEYTGkmlBcGBGirjuD9vXbe','Lab Administrator');

INSERT IGNORE INTO equipment (id,code,name,category,total_qty,location,notes) VALUES
(1,'MC-001','ESP32 DevKit V1','Microcontroller',12,'Cabinet A · 01','Wi-Fi/Bluetooth development board'),
(2,'SN-001','DHT22 Temperature Sensor','Sensor',8,'Cabinet A · 02','Temperature and humidity'),
(3,'MC-002','Arduino Uno R3','Microcontroller',6,'Cabinet A · 01','ATmega328P development board'),
(4,'SN-002','Load Cell + HX711','Sensor',4,'Cabinet B · 01','Weight measurement module'),
(5,'MI-001','Digital Multimeter','Measuring instrument',3,'Cabinet C · 02','Check battery before use'),
(6,'CP-001','Breadboard 830 Points','Components',10,'Cabinet B · 02','Solderless prototyping'),
(7,'AC-001','Jumper Wire Set','Accessories',15,'Drawer D · 01','Male-to-male set'),
(8,'MI-002','Digital Oscilloscope','Measuring instrument',2,'Bench 02','Return probes with device');

INSERT IGNORE INTO loans (id,equipment_id,borrower,quantity,loan_date,due_date,returned_at,purpose) VALUES
(1,1,'Nadia Putri (Demo)',3,CURDATE()-INTERVAL 2 DAY,CURDATE()+INTERVAL 4 DAY,NULL,'IoT practice'),
(2,2,'Arif Pratama (Demo)',2,CURDATE()-INTERVAL 1 DAY,CURDATE()+INTERVAL 3 DAY,NULL,'Sensor calibration'),
(3,4,'Dina Sari (Demo)',3,CURDATE()-INTERVAL 6 DAY,CURDATE()-INTERVAL 1 DAY,NULL,'Prototype weighing'),
(4,5,'Fajar (Demo)',1,CURDATE()-INTERVAL 3 DAY,CURDATE()+INTERVAL 1 DAY,NULL,'Circuit testing'),
(5,8,'Tim Praktikum A (Demo)',2,CURDATE()-INTERVAL 2 DAY,CURDATE()+INTERVAL 2 DAY,NULL,'Oscilloscope practice'),
(6,3,'Nadia Putri (Demo)',2,CURDATE()-INTERVAL 9 DAY,CURDATE()-INTERVAL 4 DAY,CURDATE()-INTERVAL 5 DAY,'Embedded systems');
