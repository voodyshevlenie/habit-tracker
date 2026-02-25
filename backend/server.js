const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000; // Render даст свой порт
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/frontend', express.static(path.join(__dirname, '../frontend')));

// 👇 ВАЖНО: обрабатываем корневой маршрут
app.get('/', (req, res) => {
    res.redirect('/frontend/index.html');
});

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use('/api/', limiter);

// Настройка multer для загрузки фото
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

// Инициализация базы данных
const db = new sqlite3.Database(path.join(__dirname, 'database.sqlite'), (err) => {
    if (err) console.error('DB connection error:', err);
    else console.log('Connected to SQLite database');
});

// Создание таблиц
db.serialize(() => {
    // Пользователи
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        avatar TEXT DEFAULT 'default-avatar.png',
        bio TEXT DEFAULT '',
        theme TEXT DEFAULT 'light',
        total_points INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Привычки
    db.run(`CREATE TABLE IF NOT EXISTS habits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        points INTEGER DEFAULT 10,
        streak INTEGER DEFAULT 0,
        last_done DATE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    // История выполнения привычек
    db.run(`CREATE TABLE IF NOT EXISTS habit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        habit_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        completed_at DATE DEFAULT CURRENT_DATE,
        points_earned INTEGER,
        FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    // Ачивки (достижения)
    db.run(`CREATE TABLE IF NOT EXISTS achievements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        icon TEXT,
        threshold INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Полученные ачивки пользователей
    db.run(`CREATE TABLE IF NOT EXISTS user_achievements (
        user_id INTEGER NOT NULL,
        achievement_id INTEGER NOT NULL,
        earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
        PRIMARY KEY(user_id, achievement_id)
    )`);

    // Цитаты для мотивации
    db.run(`CREATE TABLE IF NOT EXISTS quotes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        author TEXT DEFAULT 'Unknown'
    )`);

    // Добавляем стандартные ачивки, если их нет
    const achievements = [
        ['Первый шаг', 'Выполни первую привычку', '🌱', 10],
        ['Заряженный', 'Накопи 50 баллов', '⚡', 50],
        ['Профи', 'Накопи 150 баллов', '🧠', 150],
        ['Магистр привычек', 'Накопи 300 баллов', '👑', 300],
        ['Легенда', 'Накопи 500 баллов', '🏆', 500],
        ['Неделя без пропусков', 'Выполняй привычки 7 дней подряд', '📅', 7],
        ['Месячный рубеж', '30 дней регулярности', '🔥', 30]
    ];

    achievements.forEach(([name, desc, icon, threshold]) => {
        db.run(`INSERT OR IGNORE INTO achievements (name, description, icon, threshold) VALUES (?, ?, ?, ?)`,
            [name, desc, icon, threshold]);
    });

    // Стандартные цитаты
    const quotes = [
        ['Маленькие шаги каждый день приводят к большим результатам', 'Лао Цзы'],
        ['Привычка — вторая натура', 'Цицерон'],
        ['Секрет вашего будущего скрыт в ваших ежедневных рутинах', 'Майк Мёрдок'],
        ['Дисциплина — это мост между целями и достижениями', 'Джим Рон'],
        ['Успех — это сумма маленьких усилий, повторяемых день за днём', 'Роберт Кольер']
    ];

    quotes.forEach(([text, author]) => {
        db.run(`INSERT OR IGNORE INTO quotes (text, author) VALUES (?, ?)`, [text, author]);
    });
});

// ========== API ENDPOINTS ==========
// (весь код API остается точно таким же, как был)
// Регистрация
app.post('/api/register', async (req, res) => {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
        return res.status(400).json({ error: 'All fields required' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        db.run(
            `INSERT INTO users (username, email, password) VALUES (?, ?, ?)`,
            [username, email, hashedPassword],
            function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE')) {
                        return res.status(400).json({ error: 'Username or email already exists' });
                    }
                    return res.status(500).json({ error: err.message });
                }
                
                const token = jwt.sign({ id: this.lastID, username }, JWT_SECRET, { expiresIn: '7d' });
                res.json({ 
                    id: this.lastID, 
                    username, 
                    email, 
                    token,
                    avatar: 'default-avatar.png',
                    theme: 'light'
                });
            }
        );
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Вход
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    
    db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(401).json({ error: 'User not found' });
        
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(401).json({ error: 'Invalid password' });
        
        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        
        res.json({
            id: user.id,
            username: user.username,
            email: user.email,
            avatar: user.avatar,
            theme: user.theme,
            total_points: user.total_points,
            token
        });
    });
});

// Middleware для проверки токена
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ error: 'Access denied' });
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token' });
        req.user = user;
        next();
    });
}

// Получить привычки пользователя
app.get('/api/habits', authenticateToken, (req, res) => {
    db.all(
        `SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC`,
        [req.user.id],
        (err, habits) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(habits);
        }
    );
});

// Создать привычку
app.post('/api/habits', authenticateToken, (req, res) => {
    const { name, points } = req.body;
    
    db.run(
        `INSERT INTO habits (user_id, name, points) VALUES (?, ?, ?)`,
        [req.user.id, name, points || 10],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            
            db.get(`SELECT * FROM habits WHERE id = ?`, [this.lastID], (err, habit) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json(habit);
            });
        }
    );
});

// Отметить выполнение привычки
app.post('/api/habits/:id/complete', authenticateToken, (req, res) => {
    const habitId = req.params.id;
    const today = new Date().toISOString().split('T')[0];
    
    db.serialize(() => {
        db.get(
            `SELECT * FROM habit_logs WHERE habit_id = ? AND completed_at = ?`,
            [habitId, today],
            (err, log) => {
                if (err) return res.status(500).json({ error: err.message });
                if (log) return res.status(400).json({ error: 'Already completed today' });
                
                db.get(`SELECT * FROM habits WHERE id = ? AND user_id = ?`, [habitId, req.user.id], (err, habit) => {
                    if (err) return res.status(500).json({ error: err.message });
                    if (!habit) return res.status(404).json({ error: 'Habit not found' });
                    
                    const yesterday = new Date();
                    yesterday.setDate(yesterday.getDate() - 1);
                    const yesterdayStr = yesterday.toISOString().split('T')[0];
                    
                    db.get(
                        `SELECT * FROM habit_logs WHERE habit_id = ? AND completed_at = ?`,
                        [habitId, yesterdayStr],
                        (err, yesterdayLog) => {
                            let newStreak = yesterdayLog ? (habit.streak || 0) + 1 : 1;
                            
                            db.run(
                                `UPDATE habits SET streak = ?, last_done = ? WHERE id = ?`,
                                [newStreak, today, habitId],
                                function(err) {
                                    if (err) return res.status(500).json({ error: err.message });
                                    
                                    db.run(
                                        `INSERT INTO habit_logs (habit_id, user_id, points_earned) VALUES (?, ?, ?)`,
                                        [habitId, req.user.id, habit.points],
                                        function(err) {
                                            if (err) return res.status(500).json({ error: err.message });
                                            
                                            db.run(
                                                `UPDATE users SET total_points = total_points + ? WHERE id = ?`,
                                                [habit.points, req.user.id],
                                                function(err) {
                                                    if (err) return res.status(500).json({ error: err.message });
                                                    
                                                    checkAndUnlockAchievements(req.user.id, () => {
                                                        res.json({ 
                                                            success: true, 
                                                            points_earned: habit.points,
                                                            new_streak: newStreak 
                                                        });
                                                    });
                                                }
                                            );
                                        }
                                    );
                                }
                            );
                        }
                    );
                });
            }
        );
    });
});

// Удалить привычку
app.delete('/api/habits/:id', authenticateToken, (req, res) => {
    db.run(
        `DELETE FROM habits WHERE id = ? AND user_id = ?`,
        [req.params.id, req.user.id],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

// Получить ачивки пользователя
app.get('/api/achievements', authenticateToken, (req, res) => {
    db.all(
        `SELECT a.*, 
            CASE WHEN ua.user_id IS NOT NULL THEN 1 ELSE 0 END as unlocked
         FROM achievements a
         LEFT JOIN user_achievements ua ON a.id = ua.achievement_id AND ua.user_id = ?
         ORDER BY a.threshold`,
        [req.user.id],
        (err, achievements) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(achievements);
        }
    );
});

// Получить случайную цитату
app.get('/api/quote', (req, res) => {
    db.get(`SELECT * FROM quotes ORDER BY RANDOM() LIMIT 1`, (err, quote) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(quote || { text: 'Делай сегодня то, что другие не хотят, завтра будешь жить так, как другие не могут', author: 'Unknown' });
    });
});

// Обновить профиль
app.put('/api/profile', authenticateToken, upload.single('avatar'), (req, res) => {
    const { bio, theme } = req.body;
    let avatarPath = null;
    
    if (req.file) {
        avatarPath = req.file.filename;
    }
    
    let query = 'UPDATE users SET ';
    const params = [];
    
    if (bio) {
        query += 'bio = ?, ';
        params.push(bio);
    }
    
    if (theme) {
        query += 'theme = ?, ';
        params.push(theme);
    }
    
    if (avatarPath) {
        query += 'avatar = ?, ';
        params.push(avatarPath);
    }
    
    query = query.slice(0, -2) + ' WHERE id = ?';
    params.push(req.user.id);
    
    db.run(query, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        
        db.get(`SELECT id, username, email, avatar, bio, theme, total_points FROM users WHERE id = ?`, 
            [req.user.id], 
            (err, user) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json(user);
            }
        );
    });
});

// Получить данные пользователя
app.get('/api/user', authenticateToken, (req, res) => {
    db.get(
        `SELECT id, username, email, avatar, bio, theme, total_points FROM users WHERE id = ?`,
        [req.user.id],
        (err, user) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(user);
        }
    );
});

// Функция для проверки и разблокировки ачивок
function checkAndUnlockAchievements(userId, callback) {
    db.get(`SELECT total_points FROM users WHERE id = ?`, [userId], (err, user) => {
        if (err || !user) return callback();
        
        db.all(`SELECT * FROM achievements WHERE threshold <= ?`, [user.total_points], (err, achievements) => {
            if (err) return callback();
            
            achievements.forEach(ach => {
                db.run(
                    `INSERT OR IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?, ?)`,
                    [userId, ach.id]
                );
            });
            
            callback();
        });
    });
}

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Frontend available at /frontend/index.html`);
});