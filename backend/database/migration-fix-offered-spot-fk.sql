-- Migration: Remove foreign key constraint on queue.offered_spot_id
-- The FK references parking_spots which doesn't exist in production.
-- The actual table used is 'parking' (legacy table).
-- This FK causes a 500 error when sending manual offers.

-- Step 1: Check the FK constraint name
-- Run: SHOW CREATE TABLE queue;
-- Look for a line like: CONSTRAINT `queue_ibfk_2` FOREIGN KEY (`offered_spot_id`) REFERENCES `parking_spots` (`id`)

-- Step 2: Drop it (replace queue_ibfk_2 with the actual name from step 1)
ALTER TABLE queue DROP FOREIGN KEY queue_ibfk_2;
