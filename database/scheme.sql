CREATE DATABASE IF NOT EXISTS bidbattle;
USE bidbattle;

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auctions (
  auction_id INT AUTO_INCREMENT PRIMARY KEY,
  seller_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT,
  category VARCHAR(50),
  starting_price DECIMAL(10,2) NOT NULL,
  start_time DATETIME NOT NULL,
  end_time DATETIME NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_auctions_seller
    FOREIGN KEY (seller_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bids (
  bid_id INT AUTO_INCREMENT PRIMARY KEY,
  auction_id INT NOT NULL,
  bidder_id INT NOT NULL,
  bid_amount DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bids_auction
    FOREIGN KEY (auction_id) REFERENCES auctions(auction_id),
  CONSTRAINT fk_bids_bidder
    FOREIGN KEY (bidder_id) REFERENCES users(user_id),
  INDEX idx_bids_auction_amount (auction_id, bid_amount)
) ENGINE=InnoDB;
#Deux points à confirmer avec Yasmine avant de figer le schéma :
# les valeurs possibles de status (j'ai mis 'active' par défaut,
# sans inventer d'autres valeurs), et le type DECIMAL(10,2) pour les prix.
Show tables;
describe auctions;
describe bids;
SELECT USER() AS login_user, @@port AS port, @@hostname AS host;
SHOW DATABASES;