const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const fetch = require('node-fetch');
const https = require('https');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Конфигурация GigaChat
const GIGACHAT_CLIENT_ID = process.env.GIGACHAT_CLIENT_ID;
const GIGACHAT_CLIENT_SECRET = process.env.GIGACHAT_CLIENT_SECRET;
const GIGACHAT_AUTH_URL = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth';
const GIGACHAT_API_URL = 'https://gigachat.devices.sberbank.ru/api/v1/chat/completions';

let gigachatToken = null;
let tokenExpiresAt = null;

async function getGigaChatToken() {
    if (gigachatToken && tokenExpiresAt && tokenExpiresAt > Date.now()) {
        return gigachatToken;
    }

    try {
        const authString = Buffer.from(`${GIGACHAT_CLIENT_ID}:${GIGACHAT_CLIENT_SECRET}`).toString('base64');
        
        const response = await fetch(GIGACHAT_AUTH_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Accept': 'application/json',
                'Authorization': `Basic ${authString}`,
                'RqUID': '6f0b9d1f-9b6b-4b8b-8b0b-8b0b8b0b8b0b'
            },
            body: 'scope=GIGACHAT_API_PERS',
            agent: new https.Agent({ rejectUnauthorized: false })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        gigachatToken = data.access_token;
        tokenExpiresAt = Date.now() + (data.expires_in * 1000);
        
        console.log('✅ GigaChat token obtained successfully');
        return gigachatToken;
    } catch (error) {
        console.error('❌ Error getting GigaChat token:', error.message);
        return null;
    }
}

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/frontend', express.static(path.join(__dirname, '../frontend')));

app.get('/', (req, res) => {
    res.redirect('/frontend/index.html');
});

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use('/api/', limiter);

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
    if (err) console.error('❌ DB connection error:', err);
    else console.log('✅ Connected to SQLite database');
});

// Создание всех таблиц
db.serialize(() => {
    // Существующие таблицы
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        avatar TEXT DEFAULT 'default-avatar.png',
        bio TEXT DEFAULT '',
        theme TEXT DEFAULT 'light',
        total_points INTEGER DEFAULT 0,
        campus_coins INTEGER DEFAULT 100,
        campus_level INTEGER DEFAULT 1,
        last_position_x INTEGER DEFAULT 400,
        last_position_y INTEGER DEFAULT 250,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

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

    db.run(`CREATE TABLE IF NOT EXISTS habit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        habit_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        completed_at DATE DEFAULT CURRENT_DATE,
        points_earned INTEGER,
        FOREIGN KEY(habit_id) REFERENCES habits(id) ON DELETE CASCADE,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS achievements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        icon TEXT,
        threshold INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS user_achievements (
        user_id INTEGER NOT NULL,
        achievement_id INTEGER NOT NULL,
        earned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY(achievement_id) REFERENCES achievements(id) ON DELETE CASCADE,
        PRIMARY KEY(user_id, achievement_id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS quotes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        author TEXT DEFAULT 'Unknown'
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS chat_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    // 🔥 НОВЫЕ ТАБЛИЦЫ ДЛЯ КАМПУСА
    db.run(`CREATE TABLE IF NOT EXISTS campus (
        user_id INTEGER PRIMARY KEY,
        buildings TEXT DEFAULT '{}',
        decorations TEXT DEFAULT '[]',
        last_visited DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        item_id TEXT NOT NULL,
        item_type TEXT NOT NULL,
        item_name TEXT NOT NULL,
        item_icon TEXT NOT NULL,
        acquired_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        used BOOLEAN DEFAULT 0,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS quests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        quest_id TEXT NOT NULL,
        progress INTEGER DEFAULT 0,
        target INTEGER NOT NULL,
        completed BOOLEAN DEFAULT 0,
        completed_at DATETIME,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);

    // Добавляем стандартные ачивки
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

// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========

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

async function getUserContext(userId) {
    return new Promise((resolve, reject) => {
        db.get(`SELECT username, total_points, bio FROM users WHERE id = ?`, [userId], (err, user) => {
            if (err) return reject(err);
            
            db.all(`SELECT name, streak, points, last_done FROM habits WHERE user_id = ?`, [userId], (err, habits) => {
                if (err) return reject(err);
                
                db.all(`SELECT a.name, a.description 
                        FROM user_achievements ua
                        JOIN achievements a ON ua.achievement_id = a.id
                        WHERE ua.user_id = ?`, [userId], (err, achievements) => {
                    if (err) return reject(err);
                    
                    resolve({
                        user: {
                            username: user.username,
                            total_points: user.total_points,
                            bio: user.bio || 'Студент'
                        },
                        habits: habits.map(h => ({
                            name: h.name,
                            streak: h.streak,
                            points: h.points,
                            last_done: h.last_done
                        })),
                        achievements: achievements
                    });
                });
            });
        });
    });
}

// ========== СУЩЕСТВУЮЩИЕ API ЭНДПОИНТЫ ==========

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
                
                // Создаем кампус для нового пользователя
                const defaultBuildings = {
                    library: { id: 'library', name: 'Библиотека', x: 200, y: 150, width: 80, height: 80, unlocked: true, color: '#8B4513', icon: '📚', habitType: 'study' },
                    gym: { id: 'gym', name: 'Спортзал', x: 500, y: 300, width: 70, height: 70, unlocked: true, color: '#CD5C5C', icon: '💪', habitType: 'sport' },
                    dorm: { id: 'dorm', name: 'Общага', x: 350, y: 400, width: 100, height: 70, unlocked: true, color: '#DAA520', icon: '😴', habitType: 'sleep' },
                    lab: { id: 'lab', name: 'Лаборатория', x: 100, y: 350, width: 70, height: 70, unlocked: false, color: '#4682B4', icon: '🔬', habitType: 'achievements' }
                };
                
                db.run(
                    `INSERT INTO campus (user_id, buildings) VALUES (?, ?)`,
                    [this.lastID, JSON.stringify(defaultBuildings)]
                );
                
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
            campus_coins: user.campus_coins,
            campus_level: user.campus_level,
            token
        });
    });
});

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
                                                `UPDATE users SET total_points = total_points + ?, campus_coins = campus_coins + ? WHERE id = ?`,
                                                [habit.points, Math.floor(habit.points / 2), req.user.id],
                                                function(err) {
                                                    if (err) return res.status(500).json({ error: err.message });
                                                    
                                                    // Обновляем квесты
                                                    updateQuests(req.user.id, habit.habitType);
                                                    
                                                    checkAndUnlockAchievements(req.user.id, () => {
                                                        res.json({ 
                                                            success: true, 
                                                            points_earned: habit.points,
                                                            coins_earned: Math.floor(habit.points / 2),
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

// Функция обновления квестов
function updateQuests(userId, habitType) {
    db.run(
        `UPDATE quests SET progress = progress + 1 
         WHERE user_id = ? AND completed = 0`,
        [userId]
    );
}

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

app.get('/api/quote', (req, res) => {
    db.get(`SELECT * FROM quotes ORDER BY RANDOM() LIMIT 1`, (err, quote) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(quote || { text: 'Делай сегодня то, что другие не хотят, завтра будешь жить так, как другие не могут', author: 'Unknown' });
    });
});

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
        
        db.get(`SELECT id, username, email, avatar, bio, theme, total_points, campus_coins, campus_level FROM users WHERE id = ?`, 
            [req.user.id], 
            (err, user) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json(user);
            }
        );
    });
});

app.get('/api/user', authenticateToken, (req, res) => {
    db.get(
        `SELECT id, username, email, avatar, bio, theme, total_points, campus_coins, campus_level FROM users WHERE id = ?`,
        [req.user.id],
        (err, user) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(user);
        }
    );
});

// ========== GIGACHAT API ==========

app.get('/api/chat/history', authenticateToken, (req, res) => {
    db.all(
        `SELECT role, message, created_at FROM chat_history 
         WHERE user_id = ? 
         ORDER BY created_at DESC LIMIT 50`,
        [req.user.id],
        (err, messages) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(messages.reverse());
        }
    );
});

app.delete('/api/chat/history', authenticateToken, (req, res) => {
    db.run(
        `DELETE FROM chat_history WHERE user_id = ?`,
        [req.user.id],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

app.post('/api/chat', authenticateToken, async (req, res) => {
    const { message } = req.body;
    
    if (!message) {
        return res.status(400).json({ error: 'Message is required' });
    }
    
    try {
        db.run(
            `INSERT INTO chat_history (user_id, role, message) VALUES (?, ?, ?)`,
            [req.user.id, 'user', message]
        );
        
        const userContext = await getUserContext(req.user.id);
        const token = await getGigaChatToken();
        
        if (!token) {
            throw new Error('Failed to get GigaChat token');
        }
        
        const systemPrompt = `Ты — персональный AI-наставник для студента. 
Имя студента: ${userContext.user.username}
Баллы: ${userContext.user.total_points}
О себе: ${userContext.user.bio}

Его привычки:
${userContext.habits.map(h => `- ${h.name}: серия ${h.streak} дней, +${h.points} баллов`).join('\n')}

Достижения: ${userContext.achievements.map(a => a.name).join(', ') || 'пока нет'}

Твоя задача: мотивировать, давать советы по продуктивности, помогать с планированием. 
Отвечай кратко (не больше 3-4 предложений), дружелюбно, используй эмодзи. 
Не упоминай, что ты ИИ — будь как старший товарищ.`;

        const response = await fetch(GIGACHAT_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                model: 'GigaChat',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: message }
                ],
                temperature: 0.7,
                max_tokens: 512
            }),
            agent: new https.Agent({ rejectUnauthorized: false })
        });

        if (!response.ok) {
            throw new Error(`GigaChat API error! status: ${response.status}`);
        }

        const data = await response.json();
        const assistantMessage = data.choices[0]?.message?.content || 'Извини, я не смог обработать запрос. Попробуй еще раз.';
        
        db.run(
            `INSERT INTO chat_history (user_id, role, message) VALUES (?, ?, ?)`,
            [req.user.id, 'assistant', assistantMessage]
        );
        
        res.json({ 
            reply: assistantMessage,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('GigaChat error:', error);
        
        let errorMessage = 'Ошибка при обращении к GigaChat';
        let statusCode = 500;
        
        if (error.message.includes('401')) {
            errorMessage = 'Ошибка авторизации GigaChat. Проверьте CLIENT_ID и CLIENT_SECRET в .env файле';
            statusCode = 401;
        } else if (error.message.includes('429')) {
            errorMessage = 'Превышен лимит запросов к GigaChat. Попробуйте позже';
            statusCode = 429;
        }
        
        res.status(statusCode).json({ 
            error: errorMessage,
            details: error.message 
        });
    }
});

app.get('/api/test-gigachat', async (req, res) => {
    try {
        const token = await getGigaChatToken();
        res.json({ 
            status: token ? 'ok' : 'error',
            message: token ? 'GigaChat is ready' : 'Failed to get token',
            clientId: GIGACHAT_CLIENT_ID ? 'set' : 'missing',
            clientSecret: GIGACHAT_CLIENT_SECRET ? 'set' : 'missing'
        });
    } catch (error) {
        res.status(500).json({ 
            status: 'error',
            message: error.message
        });
    }
});

// ========== 🔥 НОВЫЕ API ДЛЯ КАМПУСА ==========

// Получить состояние кампуса
app.get('/api/campus', authenticateToken, (req, res) => {
    db.get(`SELECT * FROM campus WHERE user_id = ?`, [req.user.id], (err, campus) => {
        if (err) return res.status(500).json({ error: err.message });
        
        if (!campus) {
            const defaultBuildings = {
                library: { id: 'library', name: 'Библиотека', x: 200, y: 150, width: 80, height: 80, unlocked: true, color: '#8B4513', icon: '📚', habitType: 'study' },
                gym: { id: 'gym', name: 'Спортзал', x: 500, y: 300, width: 70, height: 70, unlocked: true, color: '#CD5C5C', icon: '💪', habitType: 'sport' },
                dorm: { id: 'dorm', name: 'Общага', x: 350, y: 400, width: 100, height: 70, unlocked: true, color: '#DAA520', icon: '😴', habitType: 'sleep' },
                lab: { id: 'lab', name: 'Лаборатория', x: 100, y: 350, width: 70, height: 70, unlocked: false, color: '#4682B4', icon: '🔬', habitType: 'achievements' }
            };
            
            db.run(
                `INSERT INTO campus (user_id, buildings) VALUES (?, ?)`,
                [req.user.id, JSON.stringify(defaultBuildings)],
                function(err) {
                    if (err) return res.status(500).json({ error: err.message });
                    
                    db.get(`SELECT * FROM campus WHERE user_id = ?`, [req.user.id], (err, newCampus) => {
                        res.json(newCampus);
                    });
                }
            );
        } else {
            res.json(campus);
        }
    });
});

// Обновить позицию игрока
app.post('/api/campus/move', authenticateToken, (req, res) => {
    const { x, y } = req.body;
    
    db.run(
        `UPDATE users SET last_position_x = ?, last_position_y = ? WHERE id = ?`,
        [x, y, req.user.id],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

// Разблокировать здание
app.post('/api/campus/unlock-building', authenticateToken, (req, res) => {
    const { buildingId } = req.body;
    
    db.get(`SELECT buildings, campus_coins FROM users JOIN campus ON users.id = campus.user_id WHERE users.id = ?`, 
        [req.user.id], 
        (err, data) => {
        if (err) return res.status(500).json({ error: err.message });
        
        const buildings = JSON.parse(data.buildings);
        const building = Object.values(buildings).find(b => b.id === buildingId);
        
        if (!building) {
            return res.status(404).json({ error: 'Building not found' });
        }
        
        const cost = 100;
        
        if (data.campus_coins < cost) {
            return res.status(400).json({ error: 'Not enough coins' });
        }
        
        building.unlocked = true;
        
        db.serialize(() => {
            db.run(
                `UPDATE campus SET buildings = ? WHERE user_id = ?`,
                [JSON.stringify(buildings), req.user.id]
            );
            
            db.run(
                `UPDATE users SET campus_coins = campus_coins - ? WHERE id = ?`,
                [cost, req.user.id]
            );
            
            res.json({ success: true, buildings });
        });
    });
});

// Получить инвентарь
app.get('/api/inventory', authenticateToken, (req, res) => {
    db.all(
        `SELECT * FROM inventory WHERE user_id = ? AND used = 0`,
        [req.user.id],
        (err, items) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(items);
        }
    );
});

// Использовать предмет из инвентаря
app.post('/api/inventory/use', authenticateToken, (req, res) => {
    const { itemId } = req.body;
    
    db.run(
        `UPDATE inventory SET used = 1 WHERE id = ? AND user_id = ?`,
        [itemId, req.user.id],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        }
    );
});

// Получить активные квесты
app.get('/api/quests', authenticateToken, (req, res) => {
    db.all(
        `SELECT * FROM quests WHERE user_id = ? AND completed = 0`,
        [req.user.id],
        (err, quests) => {
            if (err) return res.status(500).json({ error: err.message });
            
            // Если квестов нет, создаем стандартные
            if (quests.length === 0) {
                const defaultQuests = [
                    { quest_id: 'early-bird', target: 5, name: 'Ранняя пташка' },
                    { quest_id: 'sport-streak', target: 7, name: 'Спортивная серия' },
                    { quest_id: 'study-master', target: 10, name: 'Мастер учебы' }
                ];
                
                defaultQuests.forEach(q => {
                    db.run(
                        `INSERT INTO quests (user_id, quest_id, progress, target) VALUES (?, ?, 0, ?)`,
                        [req.user.id, q.quest_id, q.target]
                    );
                });
                
                db.all(
                    `SELECT * FROM quests WHERE user_id = ? AND completed = 0`,
                    [req.user.id],
                    (err, newQuests) => {
                        res.json(newQuests);
                    }
                );
            } else {
                res.json(quests);
            }
        }
    );
});

// Награда за квест
app.post('/api/quests/complete', authenticateToken, (req, res) => {
    const { questId } = req.body;
    
    db.run(
        `UPDATE quests SET completed = 1, completed_at = CURRENT_TIMESTAMP 
         WHERE user_id = ? AND quest_id = ?`,
        [req.user.id, questId],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            
            // Даем награду
            db.run(
                `UPDATE users SET campus_coins = campus_coins + 50 WHERE id = ?`,
                [req.user.id]
            );
            
            // Добавляем предмет в инвентарь
            db.run(
                `INSERT INTO inventory (user_id, item_id, item_type, item_name, item_icon) 
                 VALUES (?, ?, 'decoration', 'Украшение', 'fa-tree')`,
                [req.user.id, 'reward_' + Date.now()]
            );
            
            res.json({ success: true, reward: { coins: 50, item: 'Украшение' } });
        }
    );
});

app.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);
    console.log(`✅ Frontend available at /frontend/index.html`);
    console.log(`📝 Test GigaChat: http://localhost:${PORT}/api/test-gigachat`);
});