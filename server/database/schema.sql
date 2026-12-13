-- SigCafe schema (from data dictionary 3.3, indexes 3.5, constraints 3.6)
CREATE DATABASE IF NOT EXISTS sigcafe;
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

INSERT INTO StudyTables (tableNumber, capacity, location, hasPowerOutlet) VALUES
('T01',2,'Window side',TRUE),('T02',2,'Window side',TRUE),('T03',4,'Center',FALSE),('T04',4,'Center',TRUE),
('T05',6,'Back area',TRUE),('T06',6,'Back area',FALSE),('T07',2,'Corner',TRUE),('T08',8,'Group room',TRUE);
