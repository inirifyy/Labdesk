<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'
]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const CATEGORIES = ['Sensor', 'Microcontroller', 'Measuring instrument', 'Components', 'Accessories'];

class ApiError extends RuntimeException {
    public int $status;
    public function __construct(string $message, int $status = 400) {
        parent::__construct($message);
        $this->status = $status;
    }
}

function respond(array $data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function csrfToken(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

function sessionData(): array {
    return ['user' => $_SESSION['user'] ?? null, 'csrf' => csrfToken(), 'today' => date('Y-m-d')];
}

function requireLogin(): void {
    if (empty($_SESSION['user'])) throw new ApiError('Please sign in first.', 401);
}

function textField(array $body, string $key, int $max, bool $required = true): string {
    $value = $body[$key] ?? '';
    if (!is_string($value)) throw new ApiError('Invalid ' . $key . '.');
    $value = trim($value);
    if (($required && $value === '') || strlen($value) > $max) {
        throw new ApiError(ucfirst($key) . ' must contain ' . ($required ? '1–' : '0–') . $max . ' characters.');
    }
    return $value;
}

function intField(array $body, string $key, int $min = 1, int $max = 10000): int {
    $raw = $body[$key] ?? null;
    if (!is_int($raw) && !is_string($raw)) throw new ApiError('Invalid ' . $key . '.');
    $value = filter_var($raw, FILTER_VALIDATE_INT);
    if ($value === false || $value < $min || $value > $max) {
        throw new ApiError(ucfirst($key) . " must be a whole number from $min to $max.");
    }
    return (int)$value;
}

function dateField(array $body, string $key): string {
    $value = textField($body, $key, 10);
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if ($date === false || $date->format('Y-m-d') !== $value) {
        throw new ApiError('Enter a valid date.');
    }
    return $value;
}

// Serialize changes to the same equipment so two loans cannot claim the same stock.
function lockEquipment(PDO $pdo, int $id): array {
    $stmt = $pdo->prepare('SELECT * FROM equipment WHERE id = ? FOR UPDATE');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) throw new ApiError('Equipment not found.', 404);
    return $row;
}

function activeQuantity(PDO $pdo, int $id): int {
    $stmt = $pdo->prepare('SELECT COALESCE(SUM(quantity), 0) FROM loans WHERE equipment_id = ? AND returned_at IS NULL');
    $stmt->execute([$id]);
    return (int)$stmt->fetchColumn();
}

function transaction(PDO $pdo, callable $work) {
    $pdo->beginTransaction();
    try {
        $result = $work();
        $pdo->commit();
        return $result;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function equipmentFields(array $body): array {
    $code = strtoupper(textField($body, 'code', 16));
    if (!preg_match('/^[A-Z0-9-]{2,16}$/', $code)) {
        throw new ApiError('Code must be 2–16 letters, numbers or hyphens.');
    }
    $category = textField($body, 'category', 40);
    if (!in_array($category, CATEGORIES, true)) throw new ApiError('Choose a valid category.');
    return [
        $code,
        textField($body, 'name', 100),
        $category,
        intField($body, 'total_qty'),
        textField($body, 'location', 80),
        textField($body, 'notes', 250, false)
    ];
}

function dashboard(PDO $pdo): array {
    $equipment = $pdo->query(
        "SELECT e.id, e.code, e.name, e.category, e.total_qty, e.location, e.notes,
                COALESCE(a.borrowed, 0) AS borrowed,
                e.total_qty - COALESCE(a.borrowed, 0) AS available,
                COALESCE(a.history_count, 0) AS history_count
         FROM equipment e
         LEFT JOIN (
           SELECT equipment_id, SUM(CASE WHEN returned_at IS NULL THEN quantity ELSE 0 END) AS borrowed,
                  COUNT(*) AS history_count
           FROM loans GROUP BY equipment_id
         ) a ON a.equipment_id = e.id
         ORDER BY e.name, e.code"
    )->fetchAll();

    $loans = $pdo->query(
        "SELECT l.id, l.equipment_id, e.name AS equipment_name, e.code,
                l.borrower, l.quantity, l.loan_date, l.due_date, l.returned_at, l.purpose,
                CASE WHEN l.returned_at IS NOT NULL THEN 'returned'
                     WHEN l.due_date < CURDATE() THEN 'overdue'
                     ELSE 'active' END AS status
         FROM loans l JOIN equipment e ON e.id = l.equipment_id
         ORDER BY l.loan_date DESC, l.id DESC"
    )->fetchAll();

    return ['equipment' => $equipment, 'loans' => $loans, 'today' => date('Y-m-d')];
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = $_GET['action'] ?? 'session';
    if (!is_string($action)) throw new ApiError('Invalid action.');

    if ($method === 'GET') {
        if ($action === 'session') respond(sessionData());
        requireLogin();
        if ($action === 'dashboard') respond(dashboard(db()));
        throw new ApiError('Action not found.', 404);
    }

    if ($method !== 'POST') throw new ApiError('Method not allowed.', 405);

    try {
        $body = json_decode(file_get_contents('php://input'), true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        throw new ApiError('Invalid JSON request.');
    }
    if (!is_array($body)) throw new ApiError('Invalid request.');

    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || !hash_equals(csrfToken(), $token)) {
        throw new ApiError('Session token expired. Refresh the page and try again.', 403);
    }

    if ($action === 'login') {
        $username = textField($body, 'username', 40);
        $password = $body['password'] ?? '';
        if (!is_string($password) || strlen($password) > 128 || $password === '') {
            throw new ApiError('Invalid username or password.', 401);
        }
        $stmt = db()->prepare('SELECT id, username, display_name, password_hash FROM users WHERE username = ?');
        $stmt->execute([$username]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password, $user['password_hash'])) {
            throw new ApiError('Invalid username or password.', 401);
        }
        session_regenerate_id(true);
        $_SESSION['user'] = ['id' => (int)$user['id'], 'username' => $user['username'], 'display_name' => $user['display_name']];
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        respond(sessionData());
    }

    requireLogin();

    if ($action === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        respond(sessionData());
    }

    $pdo = db();

    switch ($action) {
        case 'equipment-create':
            $fields = equipmentFields($body);
            $stmt = $pdo->prepare('INSERT INTO equipment (code,name,category,total_qty,location,notes) VALUES (?,?,?,?,?,?)');
            try {
                $stmt->execute($fields);
            } catch (PDOException $e) {
                if (($e->errorInfo[1] ?? 0) == 1062) throw new ApiError('Equipment code already exists.', 409);
                throw $e;
            }
            respond(['message' => 'Equipment added.'], 201);
            break;

        case 'equipment-update':
            $id = intField($body, 'id', 1, PHP_INT_MAX);
            $fields = equipmentFields($body);
            transaction($pdo, function() use ($pdo, $id, $fields) {
                lockEquipment($pdo, $id);
                if ($fields[3] < activeQuantity($pdo, $id)) {
                    throw new ApiError('Total stock cannot be below the number of units currently borrowed.', 409);
                }
                $stmt = $pdo->prepare('UPDATE equipment SET code=?, name=?, category=?, total_qty=?, location=?, notes=? WHERE id=?');
                try {
                    $stmt->execute(array_merge($fields, [$id]));
                } catch (PDOException $e) {
                    if (($e->errorInfo[1] ?? 0) == 1062) throw new ApiError('Equipment code already exists.', 409);
                    throw $e;
                }
            });
            respond(['message' => 'Equipment updated.']);
            break;

        case 'equipment-delete':
            $id = intField($body, 'id', 1, PHP_INT_MAX);
            transaction($pdo, function() use ($pdo, $id) {
                lockEquipment($pdo, $id);
                $stmt = $pdo->prepare('SELECT COUNT(*) FROM loans WHERE equipment_id = ?');
                $stmt->execute([$id]);
                if ((int)$stmt->fetchColumn() > 0) {
                    throw new ApiError('Equipment with loan history cannot be deleted. Keep the history intact.', 409);
                }
                $stmt = $pdo->prepare('DELETE FROM equipment WHERE id = ?');
                $stmt->execute([$id]);
            });
            respond(['message' => 'Equipment deleted.']);
            break;

        case 'loan-create':
            $id = intField($body, 'equipment_id', 1, PHP_INT_MAX);
            $borrower = textField($body, 'borrower', 100);
            $quantity = intField($body, 'quantity');
            $due = dateField($body, 'due_date');
            $purpose = textField($body, 'purpose', 250, false);
            $today = date('Y-m-d');
            if ($due < $today) throw new ApiError('Due date cannot be before today.');
            transaction($pdo, function() use ($pdo, $id, $borrower, $quantity, $due, $purpose, $today) {
                $equipment = lockEquipment($pdo, $id);
                $available = (int)$equipment['total_qty'] - activeQuantity($pdo, $id);
                if ($quantity > $available) {
                    throw new ApiError("Only $available unit(s) are available.", 409);
                }
                $stmt = $pdo->prepare('INSERT INTO loans (equipment_id,borrower,quantity,loan_date,due_date,purpose) VALUES (?,?,?,?,?,?)');
                $stmt->execute([$id, $borrower, $quantity, $today, $due, $purpose]);
            });
            respond(['message' => 'Loan recorded.'], 201);
            break;

        case 'loan-return':
            $id = intField($body, 'id', 1, PHP_INT_MAX);
            // Identify equipment before locking it; the loan is checked again under the lock.
            $stmt = $pdo->prepare('SELECT equipment_id FROM loans WHERE id=?');
            $stmt->execute([$id]);
            $equipmentId = $stmt->fetchColumn();
            if ($equipmentId === false) throw new ApiError('Loan not found.', 404);
            transaction($pdo, function() use ($pdo, $id, $equipmentId) {
                lockEquipment($pdo, (int)$equipmentId);
                $stmt = $pdo->prepare('SELECT returned_at FROM loans WHERE id=? FOR UPDATE');
                $stmt->execute([$id]);
                $loan = $stmt->fetch();
                if (!$loan) throw new ApiError('Loan not found.', 404);
                if ($loan['returned_at'] !== null) throw new ApiError('This loan has already been returned.', 409);
                $stmt = $pdo->prepare('UPDATE loans SET returned_at=NOW() WHERE id=?');
                $stmt->execute([$id]);
            });
            respond(['message' => 'Return recorded. Stock is available again.']);
            break;

        default:
            throw new ApiError('Action not found.', 404);
    }
} catch (ApiError $e) {
    respond(['error' => $e->getMessage()], $e->status);
} catch (PDOException $e) {
    error_log('LabDesk database: ' . $e->getMessage());
    respond(['error' => 'Database error. Start MySQL, import dbLabdesk.sql, and check config.php.'], 500);
} catch (Throwable $e) {
    error_log('LabDesk: ' . $e->getMessage());
    respond(['error' => 'Unexpected server error. Check the PHP error log.'], 500);
}
