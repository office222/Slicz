<?php
declare(strict_types=1);

namespace Saveers;

use PDO;
use PDOException;
use RuntimeException;

/**
 * PDO connection factory. Prepared statements only; emulation disabled.
 */
final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        $host    = Config::get('DB_HOST', 'localhost');
        $port    = Config::int('DB_PORT', 3306);
        $name    = Config::get('DB_NAME', '');
        $user    = Config::get('DB_USER', '');
        // DB_PASSWORD is the documented name; DB_PASS is kept for the
        // original public catalog .env written in checkpoint #6.
        $pass    = Config::get('DB_PASSWORD', Config::get('DB_PASS', ''));
        $charset = Config::get('DB_CHARSET', 'utf8mb4');

        if ($name === '' || $user === '') {
            throw new RuntimeException('Database configuration is incomplete.');
        }

        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);

        try {
            self::$pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
            ]);
            // Always work in UTC regardless of server locale.
            self::$pdo->exec("SET time_zone = '+00:00'");
        } catch (PDOException $e) {
            // Never leak credentials or DSN details to the caller.
            throw new RuntimeException('Database connection failed.', 0, $e);
        }

        return self::$pdo;
    }

    public static function healthy(): bool
    {
        try {
            return (int) self::pdo()->query('SELECT 1')->fetchColumn() === 1;
        } catch (\Throwable) {
            return false;
        }
    }
}
