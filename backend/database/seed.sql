-- Seed data: Skapa 52 parkeringsplatser
-- Platser 1-42: Motorvärmare
-- Platser 43-52: Carport (10 st)

-- Rensa befintliga platser (om de finns)
DELETE FROM parking_spots;

-- Skapa 42 motorvärmare-platser (1-42)
INSERT INTO parking_spots (spot_number, type, status) VALUES
(1, 'motorvarmare', 'available'),
(2, 'motorvarmare', 'available'),
(3, 'motorvarmare', 'available'),
(4, 'motorvarmare', 'available'),
(5, 'motorvarmare', 'available'),
(6, 'motorvarmare', 'available'),
(7, 'motorvarmare', 'available'),
(8, 'motorvarmare', 'available'),
(9, 'motorvarmare', 'available'),
(10, 'motorvarmare', 'available'),
(11, 'motorvarmare', 'available'),
(12, 'motorvarmare', 'available'),
(13, 'motorvarmare', 'available'),
(14, 'motorvarmare', 'available'),
(15, 'motorvarmare', 'available'),
(16, 'motorvarmare', 'available'),
(17, 'motorvarmare', 'available'),
(18, 'motorvarmare', 'available'),
(19, 'motorvarmare', 'available'),
(20, 'motorvarmare', 'available'),
(21, 'motorvarmare', 'available'),
(22, 'motorvarmare', 'available'),
(23, 'motorvarmare', 'available'),
(24, 'motorvarmare', 'available'),
(25, 'motorvarmare', 'available'),
(26, 'motorvarmare', 'available'),
(27, 'motorvarmare', 'available'),
(28, 'motorvarmare', 'available'),
(29, 'motorvarmare', 'available'),
(30, 'motorvarmare', 'available'),
(31, 'motorvarmare', 'available'),
(32, 'motorvarmare', 'available'),
(33, 'motorvarmare', 'available'),
(34, 'motorvarmare', 'available'),
(35, 'motorvarmare', 'available'),
(36, 'motorvarmare', 'available'),
(37, 'motorvarmare', 'available'),
(38, 'motorvarmare', 'available'),
(39, 'motorvarmare', 'available'),
(40, 'motorvarmare', 'available'),
(41, 'motorvarmare', 'available'),
(42, 'motorvarmare', 'available');

-- Skapa 10 carport-platser (43-52)
INSERT INTO parking_spots (spot_number, type, status) VALUES
(43, 'carport', 'available'),
(44, 'carport', 'available'),
(45, 'carport', 'available'),
(46, 'carport', 'available'),
(47, 'carport', 'available'),
(48, 'carport', 'available'),
(49, 'carport', 'available'),
(50, 'carport', 'available'),
(51, 'carport', 'available'),
(52, 'carport', 'available');
