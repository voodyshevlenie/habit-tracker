// Автоматическое определение API_URL
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3000/api'
    : `https://${window.location.hostname}/api`;

console.log('API_URL:', API_URL);

let currentUser = null;
let authToken = localStorage.getItem('authToken');
let chatHistory = [];
let habits = [];

// DOM элементы
const loadingScreen = document.getElementById('loadingScreen');
const authContainer = document.getElementById('authContainer');
const mainApp = document.getElementById('mainApp');
const notificationContainer = document.getElementById('notificationContainer');

// Заглушки для аватарок (без via.placeholder.com)
const defaultAvatar = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'50\' height=\'50\' viewBox=\'0 0 50 50\'%3E%3Ccircle cx=\'25\' cy=\'25\' r=\'25\' fill=\'%232a9d8f\'/%3E%3Ctext x=\'25\' y=\'35\' font-size=\'25\' text-anchor=\'middle\' fill=\'white\' font-family=\'Arial\'%3E👤%3C/text%3E%3C/svg%3E';
const defaultAvatarBig = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'150\' height=\'150\' viewBox=\'0 0 150 150\'%3E%3Ccircle cx=\'75\' cy=\'75\' r=\'75\' fill=\'%232a9d8f\'/%3E%3Ctext x=\'75\' y=\'105\' font-size=\'70\' text-anchor=\'middle\' fill=\'white\' font-family=\'Arial\'%3E👤%3C/text%3E%3C/svg%3E';

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    if (authToken) {
        try {
            const response = await fetch(`${API_URL}/user`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            
            if (response.ok) {
                currentUser = await response.json();
                applyUserTheme();
                showMainApp();
                loadQuote();
                loadChatHistory();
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
    
    loadHabits();
    loadAchievements();
    updateProfileUI();
    loadCampusData();
    loadInventory();
    loadQuests();
    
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
    if (pageId === 'campus') {
        if (window.campus) {
            window.campus.loadUserData();
            window.campus.draw();
        } else {
            setTimeout(() => {
                if (document.getElementById('campusCanvas') && typeof VirtualCampus !== 'undefined') {
                    window.campus = new VirtualCampus('campusCanvas', currentUser?.id);
                }
            }, 100);
        }
        loadInventory();
        loadQuests();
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

document.getElementById('showAddHabitBtn').addEventListener('click', () => {
    document.getElementById('addHabitForm').classList.remove('hidden');
});

document.getElementById('cancelAddHabit').addEventListener('click', () => {
    document.getElementById('addHabitForm').classList.add('hidden');
    document.getElementById('habitName').value = '';
    document.getElementById('habitPoints').value = '10';
});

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

async function completeHabit(habitId) {
    try {
        const response = await fetch(`${API_URL}/habits/${habitId}/complete`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        const data = await response.json();
        
        if (response.ok) {
            await loadHabits();
            await loadUserData();
            if (window.campus) window.campus.loadUserCampus();
            showNotification(`+${data.points_earned} баллов! +${data.coins_earned} монет`, 'success');
            loadQuote();
        } else {
            showNotification(data.error || 'Ошибка', 'error');
        }
    } catch (error) {
        showNotification('Ошибка соединения', 'error');
    }
}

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
    
    const baseUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000'
        : `https://${window.location.hostname}`;
    
    // Боковое меню
    document.getElementById('sidebarName').textContent = currentUser.username;
    document.getElementById('sidebarPoints').textContent = `${currentUser.total_points || 0} баллов`;
    document.getElementById('sidebarAvatar').src = currentUser.avatar && currentUser.avatar !== 'default-avatar.png'
        ? `${baseUrl}/uploads/${currentUser.avatar}`
        : defaultAvatar;
    
    // Страница профиля
    document.getElementById('profileUsername').textContent = currentUser.username;
    document.getElementById('profileEmail').textContent = currentUser.email;
    document.getElementById('profileBio').textContent = currentUser.bio || 'Пока ничего не рассказал о себе';
    document.getElementById('profileTotalPoints').textContent = currentUser.total_points || 0;
    document.getElementById('profileHabitsCount').textContent = habits.length;
    document.getElementById('profileAvatarImg').src = currentUser.avatar && currentUser.avatar !== 'default-avatar.png'
        ? `${baseUrl}/uploads/${currentUser.avatar}`
        : defaultAvatarBig;
    
    // Кампус
    document.getElementById('campusCoins').textContent = currentUser.campus_coins || 0;
    document.getElementById('campusLevel').textContent = currentUser.campus_level || 1;
    
    fetch(`${API_URL}/achievements`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
    })
    .then(res => res.json())
    .then(achievements => {
        const unlocked = achievements.filter(a => a.unlocked).length;
        document.getElementById('profileAchievementsCount').textContent = unlocked;
    });
}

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

// ========== ЧАТ ==========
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

function renderChatMessages() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    
    if (chatHistory.length === 0) {
        container.innerHTML = `
            <div class="message assistant">
                <div class="message-avatar"><i class="fas fa-robot"></i></div>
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
            hour: '2-digit', minute: '2-digit'
        });
        
        return `
            <div class="message ${isUser ? 'user' : 'assistant'}">
                <div class="message-avatar">${isUser ? '<i class="fas fa-user"></i>' : '<i class="fas fa-robot"></i>'}</div>
                <div class="message-content">
                    <p>${msg.message.replace(/\n/g, '<br>')}</p>
                    <span class="message-time">${time}</span>
                </div>
            </div>
        `;
    }).join('');
    
    scrollToBottom();
}

async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const message = input.value.trim();
    if (!message) return;
    
    input.value = '';
    autoResize(input);
    
    const tempMessage = { role: 'user', message, created_at: new Date().toISOString() };
    chatHistory.push(tempMessage);
    renderChatMessages();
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
        
        hideTypingIndicator();
        const data = await response.json();
        
        if (response.ok) {
            chatHistory.push({
                role: 'assistant',
                message: data.reply,
                created_at: data.timestamp || new Date().toISOString()
            });
            renderChatMessages();
        } else {
            showNotification(data.error || 'Ошибка при отправке', 'error');
            chatHistory.push({
                role: 'assistant',
                message: '😔 Извини, произошла ошибка. Попробуй еще раз через минуту.',
                created_at: new Date().toISOString()
            });
            renderChatMessages();
        }
    } catch (error) {
        hideTypingIndicator();
        showNotification('Ошибка соединения', 'error');
        chatHistory.push({
            role: 'assistant',
            message: '😔 Потеряно соединение с сервером. Проверь интернет.',
            created_at: new Date().toISOString()
        });
        renderChatMessages();
    }
}

function showTypingIndicator() {
    const container = document.getElementById('chatMessages');
    if (!container) return;
    
    const indicator = document.createElement('div');
    indicator.id = 'typingIndicator';
    indicator.className = 'message assistant typing';
    indicator.innerHTML = `
        <div class="message-avatar"><i class="fas fa-robot"></i></div>
        <div class="message-content"><div class="typing-dots"><span></span><span></span><span></span></div></div>
    `;
    container.appendChild(indicator);
    scrollToBottom();
}

function hideTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) indicator.remove();
}

function autoResize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = (textarea.scrollHeight) + 'px';
}

function scrollToBottom() {
    const container = document.getElementById('chatMessages');
    if (container) container.scrollTop = container.scrollHeight;
}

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

document.getElementById('sendChatBtn')?.addEventListener('click', sendChatMessage);

document.getElementById('chatInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
    }
});

document.querySelectorAll('.suggestion-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.getElementById('chatInput').value = btn.dataset.suggestion;
        autoResize(document.getElementById('chatInput'));
        sendChatMessage();
    });
});

// ========== КАМПУС ==========
async function loadCampusData() {
    try {
        const response = await fetch(`${API_URL}/campus`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (response.ok) {
            const data = await response.json();
            console.log('Campus data loaded:', data);
        }
    } catch (error) {
        console.error('Error loading campus:', error);
    }
}

async function loadInventory() {
    try {
        const response = await fetch(`${API_URL}/inventory`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            const items = await response.json();
            renderInventory(items);
        }
    } catch (error) {
        console.error('Error loading inventory:', error);
    }
}

function renderInventory(items) {
    const grid = document.getElementById('inventoryGrid');
    if (!grid) return;
    
    if (items.length === 0) {
        grid.innerHTML = '<p class="empty-state">Инвентарь пуст. Выполняй квесты, чтобы получить предметы!</p>';
        return;
    }
    
    grid.innerHTML = items.map(item => `
        <div class="inventory-item" data-item-id="${item.id}" data-item-type="${item.item_type}" onclick="useInventoryItem(${item.id})">
            <i class="fas ${item.item_icon}"></i>
            <span>${item.item_name}</span>
        </div>
    `).join('');
}

async function loadQuests() {
    try {
        const response = await fetch(`${API_URL}/quests`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        
        if (response.ok) {
            const quests = await response.json();
            renderQuests(quests);
        }
    } catch (error) {
        console.error('Error loading quests:', error);
    }
}

function renderQuests(quests) {
    const list = document.getElementById('questsList');
    if (!list) return;
    
    if (quests.length === 0) {
        list.innerHTML = '<p class="empty-state">Нет активных квестов</p>';
        return;
    }
    
    list.innerHTML = quests.map(quest => {
        const progressPercent = (quest.progress / quest.target) * 100;
        return `
            <div class="quest-item">
                <div class="quest-icon">${getQuestIcon(quest.quest_id)}</div>
                <div class="quest-info">
                    <h4>${getQuestName(quest.quest_id)}</h4>
                    <div class="quest-progress">
                        <div class="quest-progress-bar" style="width: ${progressPercent}%"></div>
                    </div>
                </div>
                <div class="quest-reward">
                    <i class="fas fa-coins"></i> 50
                </div>
            </div>
        `;
    }).join('');
}

function getQuestIcon(questId) {
    const icons = {
        'early-bird': '🌅',
        'sport-streak': '⚡',
        'study-master': '📚'
    };
    return icons[questId] || '📋';
}

function getQuestName(questId) {
    const names = {
        'early-bird': 'Ранняя пташка (5 ранних подъемов)',
        'sport-streak': 'Спортивная серия (7 дней спорта)',
        'study-master': 'Мастер учебы (10 учебных сессий)'
    };
    return names[questId] || 'Квест';
}

async function useInventoryItem(itemId) {
    try {
        const response = await fetch(`${API_URL}/inventory/use`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ itemId })
        });
        
        if (response.ok) {
            showNotification('Предмет использован!', 'success');
            loadInventory();
        }
    } catch (error) {
        showNotification('Ошибка при использовании', 'error');
    }
}

// ========== НАСТРОЙКИ ==========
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

document.getElementById('resetDataBtn').addEventListener('click', async () => {
    if (!confirm('ВНИМАНИЕ! Это удалит все ваши привычки и прогресс. Продолжить?')) return;
    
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

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notificationContainer.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// Глобальные функции
window.completeHabit = completeHabit;
window.deleteHabit = deleteHabit;
window.autoResize = autoResize;
window.clearChatHistory = clearChatHistory;
window.useInventoryItem = useInventoryItem;