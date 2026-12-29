<?php
declare(strict_types=1);

// Defaults for local XAMPP. Adjust here if your MySQL port/password differs.
const DB_HOST = '127.0.0.1';
const DB_PORT = '3306';
const DB_NAME = 'labdesk';
const DB_USER = 'root';
const DB_PASSWORD = '';

date_default_timezone_set('Asia/Makassar');

function db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $pdo = new PDO(
            'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4',
            DB_USER,
            DB_PASSWORD,
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false
            ]
        );
        $pdo->exec("SET time_zone = '+08:00'");
    }
    return $pdo;
}
