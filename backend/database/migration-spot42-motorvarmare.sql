-- Migration: Ändra plats 42 från Carport till Motorvärmare
-- Platser 1-42: Motorvärmare, Platser 43-52: Carport

UPDATE parking SET p_type = 'Motorvärmare' WHERE spot_number = 42;
