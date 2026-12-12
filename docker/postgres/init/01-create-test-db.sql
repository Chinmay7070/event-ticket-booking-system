-- Runs once, when the Postgres data volume is first created.
-- The dev database is created by POSTGRES_DB in docker-compose.yml.
-- This adds a separate database so tests never touch development data.
CREATE DATABASE ticket_booking_test;
