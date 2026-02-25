// Автоматическое определение API_URL в зависимости от окружения
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3000/api'
    : `https://${window.location.hostname}/api`;

console.log('API_URL:', API_URL);

let currentUser = null;
let authToken = localStorage.getItem('authToken');
let chatHistory = [];

// DOM элементы
const loadingScreen = document.getElementById('loadingScreen');
const authContainer = document.getElementById('authContainer');
const mainApp = document.getElementById('mainApp');
const notificationContainer = document.getElementById('notificationContainer');

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    // Проверяем сохранённый токен
    if (authToken) {
        try {
            const response = await fetch(`${API_URL}/user`, {
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            });
            
            if (response.ok) {
                currentUser = await response.json();
                applyUserTheme();
                showMainApp();
                loadQuote();
                loadChatHistory(); // Загружаем историю чата
            } else {
                localStorage.removeItem('authToken');
                showAuth();
            }
        } catch (error) {
            console.error('Auth error:', error);
            showAuth();
        }
    } else {
        showAuth();
    }
    
    loadingScreen.style.display = 'none';
}

function showAuth() {
    authContainer.style.display = 'flex';
    mainApp.style.display = 'none';
}

function showMainApp() {
    authContainer.style.display = 'none';
    mainApp.style.display = 'flex';
    
    // Загружаем данные
    loadHabits();
    loadAchievements();
    updateProfileUI();
    
    // Показываем первую страницу
    showPage('habits');
}

// ========== АВТОРИЗАЦИЯ ==========
document.getElementById('loginTab').addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.getElementById('loginTab').classList.add('active');
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    document.getElementById('loginForm').classList.add('active');
});

document.getElementById('registerTab').addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.getElementById('registerTab').classList.add('active');
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    document.getElementById('registerForm').classList.add('active');
});

// Вход
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    try {
        const response = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            currentUser = data;
            authToken = data.token;
            localStorage.setItem('authToken', authToken);
            applyUserTheme();
            showMainApp();
            showNotification('Успешный вход!', 'success');
        } else {
            showNotification(data.error || 'Ошибка входа', 'error');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
});

// Регистрация
document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const username = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const confirm = document.getElementById('registerConfirmPassword').value;
    
    if (password !== confirm) {
        showNotification('Пароли не совпадают', 'error');
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            currentUser = data;
            authToken = data.token;
            localStorage.setItem('authToken', authToken);
            applyUserTheme();
            showMainApp();
            showNotification('Регистрация успешна!', 'success');
        } else {
            showNotification(data.error || 'Ошибка регистрации', 'error');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
});

// Выход
document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('authToken');
    currentUser = null;
    authToken = null;
    showAuth();
    showNotification('Вы вышли из системы', 'info');
});

// ========== НАВИГАЦИЯ ==========
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const page = btn.dataset.page;
        showPage(page);
    });
});

function showPage(pageId) {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.nav-btn[data-page="${pageId}"]`).classList.add('active');
    
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active-page'));
    document.getElementById(`${pageId}Page`).classList.add('active-page');
    
    if (pageId === 'habits') loadHabits();
    if (pageId === 'achievements') loadAchievements();
    if (pageId === 'profile') updateProfileUI();
    if (pageId === 'chat') {
        loadChatHistory();
        scrollToBottom();
    }
}

// ========== ЦИТАТЫ ==========
async function loadQuote() {
    try {
        const response = await fetch(`${API_URL}/quote`);
        const quote = await response.json();
        
        document.getElementById('quoteText').textContent = quote.text;
        document.getElementById('quoteAuthor').textContent = `— ${quote.author}`;
    } catch (error) {
        console.error('Quote error:', error);
    }
}

// ========== ПРИВЫЧКИ ==========
let habits = [];

async function loadHabits() {
    try {
        const response = await fetch(`${API_URL}/habits`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            habits = await response.json();
            renderHabits();
        }
    } catch (error) {
        console.error('Load habits error:', error);
    }
}

function renderHabits() {
    const container = document.getElementById('habitsContainer');
    
    if (habits.length === 0) {
        container.innerHTML = '<p class="empty-state">У вас пока нет привычек. Добавьте первую!</p>';
        return;
    }
    
    container.innerHTML = habits.map(habit => {
        const today = new Date().toISOString().split('T')[0];
        const lastDone = habit.last_done ? habit.last_done.split('T')[0] : null;
        const doneToday = lastDone === today;
        
        return `
            <div class="habit-card" data-id="${habit.id}">
                <div class="habit-info">
                    <h3>${habit.name}</h3>
                    <span class="habit-points">+${habit.points} баллов</span>
                    <span class="streak-badge">🔥 ${habit.streak || 0}</span>
                </div>
                <div class="habit-actions">
                    <button class="check-btn" onclick="completeHabit(${habit.id})" ${doneToday ? 'disabled' : ''}>
                        <i class="fas fa-check"></i>
                    </button>
                    <button class="delete-btn" onclick="deleteHabit(${habit.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// Показать/скрыть форму добавления привычки
document.getElementById('showAddHabitBtn').addEventListener('click', () => {
    document.getElementById('addHabitForm').classList.remove('hidden');
});

document.getElementById('cancelAddHabit').addEventListener('click', () => {
    document.getElementById('addHabitForm').classList.add('hidden');
    document.getElementById('habitName').value = '';
    document.getElementById('habitPoints').value = '10';
});

// Добавить привычку
document.getElementById('saveHabitBtn').addEventListener('click', async () => {
    const name = document.getElementById('habitName').value.trim();
    const points = parseInt(document.getElementById('habitPoints').value);
    
    if (!name) {
        showNotification('Введите название привычки', 'error');
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/habits`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ name, points })
        });
        
        if (response.ok) {
            const newHabit = await response.json();
            habits.push(newHabit);
            renderHabits();
            document.getElementById('addHabitForm').classList.add('hidden');
            document.getElementById('habitName').value = '';
            showNotification('Привычка добавлена', 'success');
        } else {
            showNotification('Ошибка при добавлении', 'error');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
});

// Отметить привычку
async function completeHabit(habitId) {
    try {
        const response = await fetch(`${API_URL}/habits/${habitId}/complete`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const data = await response.json();
        
        if (response.ok) {
            // Обновляем данные
            await loadHabits();
            await loadUserData();
            showNotification(`+${data.points_earned} баллов! Серия: ${data.new_streak}`, 'success');
            loadQuote(); // Новая цитата для мотивации
        } else {
            showNotification(data.error || 'Ошибка', 'error');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
}

// Удалить привычку
async function deleteHabit(habitId) {
    if (!confirm('Удалить привычку?')) return;
    
    try {
        const response = await fetch(`${API_URL}/habits/${habitId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            habits = habits.filter(h => h.id !== habitId);
            renderHabits();
            await loadUserData();
            showNotification('Привычка удалена', 'info');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
}

// ========== ДОСТИЖЕНИЯ ==========
async function loadAchievements() {
    try {
        const response = await fetch(`${API_URL}/achievements`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            const achievements = await response.json();
            renderAchievements(achievements);
        }
    } catch (error) {
        console.error('Load achievements error:', error);
    }
}

function renderAchievements(achievements) {
    const container = document.getElementById('achievementsContainer');
    
    container.innerHTML = achievements.map(ach => `
        <div class="achievement-card ${ach.unlocked ? '' : 'locked'}">
            <div class="achievement-icon">${ach.icon || '🏆'}</div>
            <h3>${ach.name}</h3>
            <p>${ach.description || 'Достижение'}</p>
        </div>
    `).join('');
}

// ========== ПРОФИЛЬ ==========
async function loadUserData() {
    try {
        const response = await fetch(`${API_URL}/user`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            currentUser = await response.json();
            updateProfileUI();
        }
    } catch (error) {
        console.error('Load user data error:', error);
    }
}

function updateProfileUI() {
    if (!currentUser) return;
    
    // Базовый URL для загрузки файлов
    const baseUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000'
        : `https://${window.location.hostname}`;
    
    // Боковое меню
    document.getElementById('sidebarName').textContent = currentUser.username;
    document.getElementById('sidebarPoints').textContent = `${currentUser.total_points || 0} баллов`;
    document.getElementById('sidebarAvatar').src = currentUser.avatar && currentUser.avatar !== 'default-avatar.png'
        ? `${baseUrl}/uploads/${currentUser.avatar}`
        : 'https://via.placeholder.com/50';
    
    // Страница профиля
    document.getElementById('profileUsername').textContent = currentUser.username;
    document.getElementById('profileEmail').textContent = currentUser.email;
    document.getElementById('profileBio').textContent = currentUser.bio || 'Пока ничего не рассказал о себе';
    document.getElementById('profileTotalPoints').textContent = currentUser.total_points || 0;
    document.getElementById('profileHabitsCount').textContent = habits.length;
    document.getElementById('profileAvatarImg').src = currentUser.avatar && currentUser.avatar !== 'default-avatar.png'
        ? `${baseUrl}/uploads/${currentUser.avatar}`
        : 'https://via.placeholder.com/150';
    
    // Количество ачивок
    fetch(`${API_URL}/achievements`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
    })
    .then(res => res.json())
    .then(achievements => {
        const unlocked = achievements.filter(a => a.unlocked).length;
        document.getElementById('profileAchievementsCount').textContent = unlocked;
    });
}

// Загрузка аватара
document.getElementById('avatarUpload').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('avatar', file);
    
    try {
        const response = await fetch(`${API_URL}/profile`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${authToken}` },
            body: formData
        });
        
        if (response.ok) {
            const updatedUser = await response.json();
            currentUser = updatedUser;
            updateProfileUI();
            showNotification('Аватар обновлён', 'success');
        }
    } catch (error) {
        showNotification('Ошибка загрузки', 'error');
    }
});

// Сохранить био
document.getElementById('saveProfileBtn').addEventListener('click', async () => {
    const bio = document.getElementById('editBio').value;
    
    try {
        const response = await fetch(`${API_URL}/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ bio })
        });
        
        if (response.ok) {
            const updatedUser = await response.json();
            currentUser = updatedUser;
            updateProfileUI();
            showNotification('Профиль обновлён', 'success');
        }
    } catch (error) {
        showNotification('Ошибка сохранения', 'error');
    }
});

// ========== 🔥 GIGACHAT ЧАТ ==========

// Загрузить историю чата
async function loadChatHistory() {
    try {
        const response = await fetch(`${API_URL}/chat/history`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            chatHistory = await response.json();
            renderChatMessages();
        }
    } catch (error) {
        console.error('Load chat history error:', error);
    }
}

// Отрендерить сообщения чата
function renderChatMessages() {
    const container = document.getElementById('chatMessages');
    
    if (!container) return;
    
    if (chatHistory.length === 0) {
        container.innerHTML = `
            <div class="message assistant">
                <div class="message-avatar">
                    <i class="fas fa-robot"></i>
                </div>
                <div class="message-content">
                    <p>Привет! Я твой персональный ИИ-наставник. Могу помочь с планированием, дать совет по привычкам или просто поддержать. Что тебя интересует?</p>
                    <span class="message-time">только что</span>
                </div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = chatHistory.map(msg => {
        const isUser = msg.role === 'user';
        const time = new Date(msg.created_at).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit'
        });
        
        return `
            <div class="message ${isUser ? 'user' : 'assistant'}">
                <div class="message-avatar">
                    ${isUser ? '<i class="fas fa-user"></i>' : '<i class="fas fa-robot"></i>'}
                </div>
                <div class="message-content">
                    <p>${msg.message.replace(/\n/g, '<br>')}</p>
                    <span class="message-time">${time}</span>
                </div>
            </div>
        `;
    }).join('');
    
    scrollToBottom();
}

// Отправить сообщение в чат
async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const message = input.value.trim();
    
    if (!message) return;
    
    // Очищаем input
    input.value = '';
    autoResize(input);
    
    // Добавляем сообщение пользователя в UI сразу (optimistic update)
    const tempMessage = {
        role: 'user',
        message: message,
        created_at: new Date().toISOString()
    };
    chatHistory.push(tempMessage);
    renderChatMessages();
    
    // Показываем индикатор печати
    showTypingIndicator();
    
    try {
        const response = await fetch(`${API_URL}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ message })
        });
        
        // Убираем индикатор печати
        hideTypingIndicator();
        
        const data = await response.json();
        
        if (response.ok) {
            // Добавляем ответ ассистента
            const assistantMessage = {
                role: 'assistant',
                message: data.reply,
                created_at: data.timestamp || new Date().toISOString()
            };
            chatHistory.push(assistantMessage);
            renderChatMessages();
        } else {
            showNotification(data.error || 'Ошибка при отправке', 'error');
            
            // Добавляем сообщение об ошибке
            const errorMessage = {
                role: 'assistant',
                message: '😔 Извини, произошла ошибка. Попробуй еще раз через минуту.',
                created_at: new Date().toISOString()
            };
            chatHistory.push(errorMessage);
            renderChatMessages();
        }
    } catch (error) {
        hideTypingIndicator();
        showNotification('Ошибка соединения', 'error');
        
        // Добавляем сообщение об ошибке
        const errorMessage = {
            role: 'assistant',
            message: '😔 Потеряно соединение с сервером. Проверь интернет.',
            created_at: new Date().toISOString()
        };
        chatHistory.push(errorMessage);
        renderChatMessages();
    }
}

// Показать индикатор печати
function showTypingIndicator() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    
    const indicator = document.createElement('div');
    indicator.id = 'typingIndicator';
    indicator.className = 'message assistant typing';
    indicator.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="message-content">
            <div class="typing-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
    `;
    
    container.appendChild(indicator);
    scrollToBottom();
}

// Скрыть индикатор печати
function hideTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) indicator.remove();
}

// Авто-изменение размера textarea
function autoResize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = (textarea.scrollHeight) + 'px';
}

// Прокрутка вниз
function scrollToBottom() {
    const container = document.getElementById('chatMessages');
    if (container) {
        container.scrollTop = container.scrollHeight;
    }
}

// Очистить историю чата
async function clearChatHistory() {
    if (!confirm('Очистить всю историю переписки?')) return;
    
    try {
        const response = await fetch(`${API_URL}/chat/history`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            chatHistory = [];
            renderChatMessages();
            showNotification('История чата очищена', 'success');
        }
    } catch (error) {
        showNotification('Ошибка при очистке', 'error');
    }
}

// Обработчики для чата
document.getElementById('sendChatBtn')?.addEventListener('click', sendChatMessage);

document.getElementById('chatInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
    }
});

// Кнопки-подсказки
document.querySelectorAll('.suggestion-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const suggestion = btn.dataset.suggestion;
        document.getElementById('chatInput').value = suggestion;
        autoResize(document.getElementById('chatInput'));
        sendChatMessage();
    });
});

// ========== НАСТРОЙКИ ==========
// Переключатель темы
document.getElementById('themeToggle').addEventListener('change', async (e) => {
    const theme = e.target.checked ? 'dark' : 'light';
    document.body.className = theme;
    
    try {
        await fetch(`${API_URL}/profile`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ theme })
        });
    } catch (error) {
        console.error('Theme save error:', error);
    }
});

function applyUserTheme() {
    if (currentUser && currentUser.theme) {
        document.body.className = currentUser.theme;
        document.getElementById('themeToggle').checked = currentUser.theme === 'dark';
    }
}

// Экспорт данных
document.getElementById('exportDataBtn').addEventListener('click', () => {
    const data = {
        user: currentUser,
        habits: habits,
        chatHistory: chatHistory,
        exportDate: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `habit-tracker-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    
    showNotification('Данные экспортированы', 'success');
});

// Сброс данных
document.getElementById('resetDataBtn').addEventListener('click', async () => {
    if (!confirm('ВНИМАНИЕ! Это удалит все ваши привычки и прогресс. Продолжить?')) return;
    
    // Удаляем все привычки по одной
    for (const habit of habits) {
        await fetch(`${API_URL}/habits/${habit.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
    }
    
    habits = [];
    renderHabits();
    await loadUserData();
    showNotification('Все данные сброшены', 'info');
});

// Уведомления
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    notificationContainer.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Делаем функции глобальными для onclick
window.completeHabit = completeHabit;
window.deleteHabit = deleteHabit;
window.autoResize = autoResize;
window.clearChatHistory = clearChatHistory;