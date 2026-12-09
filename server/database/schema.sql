-- SigCafe schema (from data dictionary 3.3, indexes 3.5, constraints 3.6)
DROP DATABASE IF EXISTS sigcafe; -- re-importing resets everything
CREATE DATABASE sigcafe;
USE sigcafe;
SET time_zone = '+08:00'; -- Asia/Manila

CREATE TABLE Users (
  userID INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  fullName VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  role ENUM('Customer','Staff','Admin') NOT NULL DEFAULT 'Customer',
  phoneNumber VARCHAR(20) NULL,
  isActive BOOLEAN NOT NULL DEFAULT TRUE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role), INDEX idx_users_email (email), INDEX idx_users_status (isActive)
);

CREATE TABLE StudyTables (
  tableID INT AUTO_INCREMENT PRIMARY KEY,
  tableNumber VARCHAR(10) NOT NULL UNIQUE,
  capacity INT NOT NULL,
  status ENUM('Available','Occupied','Maintenance') NOT NULL DEFAULT 'Available',
  location VARCHAR(100) NULL,
  hasPowerOutlet BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT chk_capacity CHECK (capacity BETWEEN 1 AND 10),
  INDEX idx_studytables_status (status), INDEX idx_studytables_capacity (capacity)
);

CREATE TABLE Reservations (
  reservationID INT AUTO_INCREMENT PRIMARY KEY,
  userID INT NOT NULL,
  tableID INT NOT NULL,
  reservationDate DATE NOT NULL,
  startTime TIME NOT NULL,
  endTime TIME NOT NULL,
  numberOfGuests INT NOT NULL,
  specialRequests TEXT NULL,
  status ENUM('Pending','Confirmed','Cancelled','Rejected','Completed') NOT NULL DEFAULT 'Pending',
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_time CHECK (endTime > startTime),
  CONSTRAINT chk_guests CHECK (numberOfGuests >= 1),
  CONSTRAINT fk_res_user FOREIGN KEY (userID) REFERENCES Users(userID) ON DELETE CASCADE,
  CONSTRAINT fk_res_table FOREIGN KEY (tableID) REFERENCES StudyTables(tableID) ON DELETE CASCADE,
  INDEX idx_reservations_user (userID), INDEX idx_reservations_table (tableID),
  INDEX idx_reservations_date (reservationDate), INDEX idx_reservations_status (status),
  INDEX idx_reservations_datetime (reservationDate, startTime, endTime)
);

CREATE TABLE CheckInOut (
  checkInID INT AUTO_INCREMENT PRIMARY KEY,
  reservationID INT NOT NULL,
  checkInTime TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checkOutTime TIMESTAMP NULL,
  checkedInBy INT NULL,
  noShow BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT chk_checkout CHECK (checkOutTime IS NULL OR checkOutTime >= checkInTime),
  CONSTRAINT fk_ci_res FOREIGN KEY (reservationID) REFERENCES Reservations(reservationID) ON DELETE CASCADE,
  CONSTRAINT fk_ci_staff FOREIGN KEY (checkedInBy) REFERENCES Users(userID) ON DELETE SET NULL,
  INDEX idx_checkinout_reservation (reservationID), INDEX idx_checkinout_checkedby (checkedInBy),
  INDEX idx_checkinout_time (checkInTime), INDEX idx_checkinout_noshow (noShow)
);

CREATE TABLE Reports (
  reportID INT AUTO_INCREMENT PRIMARY KEY,
  generatedBy INT NOT NULL,
  reportType ENUM('Daily','Weekly','Monthly') NOT NULL,
  generatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fileFormat ENUM('PDF','Excel') NOT NULL,
  CONSTRAINT fk_rep_user FOREIGN KEY (generatedBy) REFERENCES Users(userID) ON DELETE CASCADE,
  INDEX idx_reports_generatedby (generatedBy), INDEX idx_reports_type (reportType), INDEX idx_reports_date (generatedAt)
);

CREATE TABLE Notifications (
  notificationID INT AUTO_INCREMENT PRIMARY KEY,
  userID INT NOT NULL,
  reservationID INT NULL,
  title VARCHAR(100) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('Info','Warning','Reminder','Approval','Rejection') NOT NULL DEFAULT 'Info',
  isRead BOOLEAN NOT NULL DEFAULT FALSE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_not_user FOREIGN KEY (userID) REFERENCES Users(userID) ON DELETE CASCADE,
  CONSTRAINT fk_not_res FOREIGN KEY (reservationID) REFERENCES Reservations(reservationID) ON DELETE SET NULL,
  INDEX idx_notifications_user (userID), INDEX idx_notifications_reservation (reservationID),
  INDEX idx_notifications_type (type), INDEX idx_notifications_read (isRead), INDEX idx_notifications_created (createdAt)
);

CREATE TABLE ReservationHistory (   -- NEW in IM101: filled by trg_reservations_after_update (requirement 12)
  historyID INT AUTO_INCREMENT PRIMARY KEY,
  reservationID INT NOT NULL,
  oldStatus VARCHAR(20) NOT NULL,
  newStatus VARCHAR(20) NOT NULL,
  changedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_hist_res FOREIGN KEY (reservationID) REFERENCES Reservations(reservationID) ON DELETE CASCADE,
  INDEX idx_history_reservation (reservationID)
);

-- ============ SAMPLE DATA (passwords are set to "password123" by: npm run seed) ============
INSERT INTO Users (username,password,fullName,email,role) VALUES
('admin','RESET_ME','Admin User','admin@sigcafe.com','Admin'),('staff','RESET_ME','Staff Member','staff@sigcafe.com','Staff'),
('staff2','RESET_ME','Maria Santos','maria@sigcafe.com','Staff'),('alex','RESET_ME','Alex Chen','alex@gmail.com','Customer'),
('emma','RESET_ME','Emma Watson','emma@gmail.com','Customer'),('james','RESET_ME','James Lee','james@gmail.com','Customer'),
('sofia','RESET_ME','Sofia Martinez','sofia@gmail.com','Customer'),('michael','RESET_ME','Michael Cruz','michael@gmail.com','Customer'),
('lisa','RESET_ME','Lisa Wang','lisa@gmail.com','Customer'),('david','RESET_ME','David Kim','david@gmail.com','Customer'),
('anna','RESET_ME','Anna Kim','anna@gmail.com','Customer'),('john','RESET_ME','John Park','john@gmail.com','Customer');
INSERT INTO StudyTables (tableNumber,capacity,location,hasPowerOutlet) VALUES
('T01',2,'Window side',1),('T02',2,'Window side',1),('T03',4,'Center',0),('T04',4,'Center',1),('T05',6,'Back area',1),('T06',6,'Back area',0),
('T07',2,'Corner',1),('T08',8,'Group room',1),('T09',4,'Center',1),('T10',2,'Corner',0),('T11',4,'Window side',1),('T12',6,'Group room',1);
INSERT INTO Reservations (userID,tableID,reservationDate,startTime,endTime,numberOfGuests,status) VALUES
(4,1,CURDATE()-INTERVAL 5 DAY,'10:00','12:00',2,'Completed'),(5,2,CURDATE()-INTERVAL 5 DAY,'12:00','14:00',2,'Completed'),
(6,3,CURDATE()-INTERVAL 4 DAY,'14:00','16:00',4,'Completed'),(7,4,CURDATE()-INTERVAL 4 DAY,'16:00','18:00',3,'Completed'),
(8,5,CURDATE()-INTERVAL 3 DAY,'10:00','12:00',5,'Completed'),(9,6,CURDATE()-INTERVAL 3 DAY,'15:00','17:00',6,'Completed'),
(10,7,CURDATE()-INTERVAL 2 DAY,'13:00','15:00',2,'Completed'),(11,8,CURDATE()-INTERVAL 2 DAY,'09:00','11:00',8,'Completed'),
(12,9,CURDATE()-INTERVAL 1 DAY,'14:00','16:00',4,'Completed'),(4,10,CURDATE()-INTERVAL 1 DAY,'16:00','18:00',2,'Completed'),
(5,1,CURDATE(),'10:00','12:00',2,'Confirmed'),(6,2,CURDATE(),'14:00','16:00',2,'Confirmed'),(7,3,CURDATE(),'17:00','19:00',3,'Pending'),
(8,4,CURDATE()+INTERVAL 1 DAY,'10:00','12:00',4,'Pending'),(9,5,CURDATE()+INTERVAL 1 DAY,'13:00','15:00',5,'Confirmed'),
(10,6,CURDATE()-INTERVAL 2 DAY,'10:00','12:00',4,'Rejected'),(11,7,CURDATE()-INTERVAL 1 DAY,'10:00','12:00',2,'Cancelled');
INSERT INTO CheckInOut (reservationID,checkInTime,checkOutTime,checkedInBy) VALUES
(1,TIMESTAMP(CURDATE()-INTERVAL 5 DAY,'10:05:00'),TIMESTAMP(CURDATE()-INTERVAL 5 DAY,'11:55:00'),2),
(2,TIMESTAMP(CURDATE()-INTERVAL 5 DAY,'12:02:00'),TIMESTAMP(CURDATE()-INTERVAL 5 DAY,'13:50:00'),2),
(3,TIMESTAMP(CURDATE()-INTERVAL 4 DAY,'14:00:00'),TIMESTAMP(CURDATE()-INTERVAL 4 DAY,'16:00:00'),3),
(4,TIMESTAMP(CURDATE()-INTERVAL 4 DAY,'16:10:00'),TIMESTAMP(CURDATE()-INTERVAL 4 DAY,'17:45:00'),3),
(5,TIMESTAMP(CURDATE()-INTERVAL 3 DAY,'10:00:00'),TIMESTAMP(CURDATE()-INTERVAL 3 DAY,'11:30:00'),2),
(6,TIMESTAMP(CURDATE()-INTERVAL 3 DAY,'15:05:00'),TIMESTAMP(CURDATE()-INTERVAL 3 DAY,'17:00:00'),2),
(7,TIMESTAMP(CURDATE()-INTERVAL 2 DAY,'13:00:00'),TIMESTAMP(CURDATE()-INTERVAL 2 DAY,'14:40:00'),3),
(8,TIMESTAMP(CURDATE()-INTERVAL 2 DAY,'09:03:00'),TIMESTAMP(CURDATE()-INTERVAL 2 DAY,'10:58:00'),3),
(9,TIMESTAMP(CURDATE()-INTERVAL 1 DAY,'14:00:00'),TIMESTAMP(CURDATE()-INTERVAL 1 DAY,'15:55:00'),2),
(10,TIMESTAMP(CURDATE()-INTERVAL 1 DAY,'16:00:00'),TIMESTAMP(CURDATE()-INTERVAL 1 DAY,'17:30:00'),2);
INSERT INTO Reports (generatedBy,reportType,fileFormat,generatedAt) VALUES
(1,'Daily','PDF',NOW()-INTERVAL 9 DAY),(1,'Daily','Excel',NOW()-INTERVAL 8 DAY),(1,'Weekly','PDF',NOW()-INTERVAL 7 DAY),
(1,'Weekly','Excel',NOW()-INTERVAL 6 DAY),(1,'Monthly','PDF',NOW()-INTERVAL 5 DAY),(1,'Daily','PDF',NOW()-INTERVAL 4 DAY),
(1,'Weekly','PDF',NOW()-INTERVAL 3 DAY),(1,'Monthly','Excel',NOW()-INTERVAL 2 DAY),(1,'Daily','Excel',NOW()-INTERVAL 1 DAY),(1,'Weekly','Excel',NOW());
INSERT INTO Notifications (userID,reservationID,title,message,type) VALUES
(2,11,'New reservation','Reservation #11 awaits approval','Reminder'),(3,11,'New reservation','Reservation #11 awaits approval','Reminder'),
(2,13,'New reservation','Reservation #13 awaits approval','Reminder'),(3,13,'New reservation','Reservation #13 awaits approval','Reminder'),
(2,14,'New reservation','Reservation #14 awaits approval','Reminder'),(5,11,'Reservation Confirmed','Your reservation #11 was confirmed.','Approval'),
(6,12,'Reservation Confirmed','Your reservation #12 was confirmed.','Approval'),(9,15,'Reservation Confirmed','Your reservation #15 was confirmed.','Approval'),
(10,16,'Reservation Rejected','Your reservation #16 was rejected.','Rejection'),(11,17,'Reservation Cancelled','Your reservation #17 was cancelled.','Info');

-- ============ DATABASE OBJECTS ============
DELIMITER $$

-- FUNCTION 1: is a table free (not in maintenance, no overlapping Pending/Confirmed booking)?
CREATE FUNCTION fn_is_table_available(p_table INT, p_date DATE, p_start TIME, p_end TIME, p_ignore INT)
RETURNS TINYINT(1) READS SQL DATA
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_n INT;
  SELECT status INTO v_status FROM StudyTables WHERE tableID = p_table;
  IF v_status IS NULL OR v_status = 'Maintenance' THEN RETURN 0; END IF;
  SELECT COUNT(*) INTO v_n FROM Reservations
   WHERE tableID = p_table AND reservationDate = p_date AND reservationID <> IFNULL(p_ignore,0)
     AND status IN ('Pending','Confirmed') AND startTime < p_end AND endTime > p_start;
  RETURN v_n = 0;
END$$

-- FUNCTION 2: % of non-maintenance tables used by a Confirmed/Completed booking in the date range
CREATE FUNCTION fn_get_utilization(p_from DATE, p_to DATE) RETURNS DECIMAL(5,2) READS SQL DATA
BEGIN
  DECLARE v_total INT; DECLARE v_used INT;
  SELECT COUNT(*) INTO v_total FROM StudyTables WHERE status <> 'Maintenance';
  SELECT COUNT(DISTINCT tableID) INTO v_used FROM Reservations
   WHERE reservationDate BETWEEN p_from AND p_to AND status IN ('Confirmed','Completed');
  RETURN IF(v_total = 0, 0, ROUND(v_used * 100 / v_total, 2));
END$$

-- FUNCTION 3: busiest starting hour of the day in the date range (NULL if no bookings)
CREATE FUNCTION fn_get_peak_hour(p_from DATE, p_to DATE) RETURNS INT READS SQL DATA
BEGIN
  DECLARE v_hour INT DEFAULT NULL;
  SELECT HOUR(startTime) INTO v_hour FROM Reservations
   WHERE reservationDate BETWEEN p_from AND p_to AND status IN ('Confirmed','Completed')
   GROUP BY HOUR(startTime) ORDER BY COUNT(*) DESC, HOUR(startTime) LIMIT 1;
  RETURN v_hour;
END$$

-- TRANSACTION 1: make a reservation (lock table row, validate, insert booking, notify staff)
CREATE PROCEDURE txn_make_reservation(IN p_user INT, IN p_table INT, IN p_date DATE, IN p_start TIME,
  IN p_end TIME, IN p_guests INT, IN p_req TEXT)
BEGIN
  DECLARE v_cap INT; DECLARE v_id INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT capacity INTO v_cap FROM StudyTables WHERE tableID = p_table FOR UPDATE;
  IF v_cap IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Table not found'; END IF;
  IF p_guests > v_cap THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Number of guests exceeds table capacity'; END IF;
  IF fn_is_table_available(p_table, p_date, p_start, p_end, 0) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Table is already booked or under maintenance for that time'; END IF;
  INSERT INTO Reservations (userID,tableID,reservationDate,startTime,endTime,numberOfGuests,specialRequests)
    VALUES (p_user,p_table,p_date,p_start,p_end,p_guests,p_req);
  SET v_id = LAST_INSERT_ID();
  INSERT INTO Notifications (userID,reservationID,title,message,type)
    SELECT userID, v_id, 'New reservation', CONCAT('Reservation #',v_id,' awaits approval'), 'Reminder'
    FROM Users WHERE role IN ('Staff','Admin') AND isActive = 1;
  COMMIT;
  SELECT v_id AS reservationID;
END$$

-- TRANSACTION 2: customer check-in (confirmed + today + not yet checked in)
CREATE PROCEDURE txn_check_in(IN p_res INT, IN p_staff INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_date DATE;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT status, reservationDate INTO v_status, v_date FROM Reservations WHERE reservationID = p_res FOR UPDATE;
  IF v_status IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reservation not found'; END IF;
  IF v_status <> 'Confirmed' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only confirmed reservations can be checked in'; END IF;
  IF v_date <> CURDATE() THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Check-in is only allowed on the reservation date'; END IF;
  IF EXISTS (SELECT 1 FROM CheckInOut WHERE reservationID = p_res) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Customer is already checked in'; END IF;
  INSERT INTO CheckInOut (reservationID, checkedInBy) VALUES (p_res, p_staff);   -- trg_checkinout_after_insert marks table Occupied
  COMMIT;
END$$

-- TRANSACTION 3: customer check-out (close check-in, complete reservation, free the table)
CREATE PROCEDURE txn_check_out(IN p_res INT)
BEGIN
  DECLARE v_ci INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT checkInID INTO v_ci FROM CheckInOut WHERE reservationID = p_res AND checkOutTime IS NULL FOR UPDATE;
  IF v_ci IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Customer is not currently checked in'; END IF;
  UPDATE CheckInOut SET checkOutTime = NOW() WHERE checkInID = v_ci;
  UPDATE Reservations SET status = 'Completed' WHERE reservationID = p_res;
  UPDATE StudyTables SET status = 'Available'
   WHERE status = 'Occupied' AND tableID = (SELECT tableID FROM Reservations WHERE reservationID = p_res);
  COMMIT;
END$$

-- PROCEDURE 1: approve / reject (staff) or cancel (staff or owner) a reservation; contains its own transaction
CREATE PROCEDURE sp_review_reservation(IN p_res INT, IN p_actor INT, IN p_role VARCHAR(10), IN p_decision VARCHAR(10))
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_owner INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  IF p_decision NOT IN ('Confirmed','Rejected','Cancelled') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Invalid decision'; END IF;
  START TRANSACTION;
  SELECT status, userID INTO v_status, v_owner FROM Reservations WHERE reservationID = p_res FOR UPDATE;
  IF v_status IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reservation not found'; END IF;
  IF p_role = 'Customer' AND (p_decision <> 'Cancelled' OR v_owner <> p_actor) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not allowed'; END IF;
  IF v_status NOT IN ('Pending','Confirmed') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Reservation is already closed'; END IF;
  IF p_decision IN ('Confirmed','Rejected') AND v_status <> 'Pending' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only pending reservations can be approved or rejected'; END IF;
  UPDATE Reservations SET status = p_decision WHERE reservationID = p_res;
  IF p_role <> 'Customer' THEN
    INSERT INTO Notifications (userID,reservationID,title,message,type)
    VALUES (v_owner, p_res, CONCAT('Reservation ',p_decision), CONCAT('Your reservation #',p_res,' was ',LOWER(p_decision),'.'),
            CASE p_decision WHEN 'Confirmed' THEN 'Approval' WHEN 'Rejected' THEN 'Rejection' ELSE 'Info' END);
  END IF;
  COMMIT;
END$$

-- PROCEDURE 2: report summary (p_admin NULL = preview only; otherwise the report is also logged in Reports)
CREATE PROCEDURE sp_generate_report(IN p_type VARCHAR(10), IN p_admin INT, IN p_format VARCHAR(10))
BEGIN
  DECLARE v_to DATE DEFAULT CURDATE(); DECLARE v_from DATE;
  SET v_from = CASE p_type WHEN 'Daily' THEN v_to WHEN 'Weekly' THEN v_to - INTERVAL 6 DAY ELSE v_to - INTERVAL 29 DAY END;
  IF p_admin IS NOT NULL THEN INSERT INTO Reports (generatedBy,reportType,fileFormat) VALUES (p_admin,p_type,p_format); END IF;
  SELECT p_type AS type, v_from AS fromDate, v_to AS toDate, COUNT(*) AS total,
         IFNULL(SUM(status = 'Completed'),0) AS completed, IFNULL(SUM(status IN ('Cancelled','Rejected')),0) AS cancelledOrRejected,
         fn_get_peak_hour(v_from, v_to) AS peakHour, fn_get_utilization(v_from, v_to) AS tableUtilization
  FROM Reservations WHERE reservationDate BETWEEN v_from AND v_to;
END$$

-- PROCEDURE 3: housekeeping - cancel Pending requests whose start time already passed
CREATE PROCEDURE sp_expire_stale_reservations()
BEGIN
  DECLARE v_n INT;
  UPDATE Reservations SET status = 'Cancelled'
   WHERE status = 'Pending' AND (reservationDate < CURDATE() OR (reservationDate = CURDATE() AND startTime < CURTIME()));
  SET v_n = ROW_COUNT();
  SELECT v_n AS expired;
END$$

-- TRIGGER 1 (BEFORE INSERT): no past-date requests, no double booking (safety net behind the transaction)
CREATE TRIGGER trg_reservations_before_insert BEFORE INSERT ON Reservations FOR EACH ROW
BEGIN
  IF NEW.status = 'Pending' AND NEW.reservationDate < CURDATE() THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot request a reservation in the past'; END IF;
  IF NEW.status IN ('Pending','Confirmed') AND fn_is_table_available(NEW.tableID, NEW.reservationDate, NEW.startTime, NEW.endTime, 0) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Table is already booked or under maintenance for that time'; END IF;
END$$

-- TRIGGER 2 (AFTER UPDATE): record every status change in ReservationHistory (requirement 12)
CREATE TRIGGER trg_reservations_after_update AFTER UPDATE ON Reservations FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status THEN
    INSERT INTO ReservationHistory (reservationID, oldStatus, newStatus) VALUES (NEW.reservationID, OLD.status, NEW.status);
  END IF;
END$$

-- TRIGGER 3 (AFTER INSERT): a check-in marks the table Occupied
CREATE TRIGGER trg_checkinout_after_insert AFTER INSERT ON CheckInOut FOR EACH ROW
BEGIN
  IF NEW.checkOutTime IS NULL THEN
    UPDATE StudyTables SET status = 'Occupied'
     WHERE tableID = (SELECT tableID FROM Reservations WHERE reservationID = NEW.reservationID);
  END IF;
END$$

DELIMITER ;
