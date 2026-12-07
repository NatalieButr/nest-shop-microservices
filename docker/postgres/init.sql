-- Database per service: у каждого сервиса своя база.
-- Сервис не имеет права лезть в чужую БД — только через API или события.
CREATE DATABASE users_db;
CREATE DATABASE orders_db;
CREATE DATABASE payments_db;
CREATE DATABASE notifications_db;
