// Класс для управления виртуальным кампусом
class VirtualCampus {
    constructor(canvasId) {
        console.log('🎮 Инициализация кампуса...');
        
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            console.error('Canvas not found!');
            return;
        }
        
        this.ctx = this.canvas.getContext('2d');
        this.token = localStorage.getItem('authToken');
        
        // Настройки камеры
        this.cameraX = 0;
        this.cameraY = 0;
        this.zoom = 1;
        this.minZoom = 0.5;
        this.maxZoom = 2;
        
        // Позиция игрока (загрузится с сервера)
        this.playerX = 400;
        this.playerY = 250;
        
        // Здания
        this.buildings = {};
        
        // Состояние
        this.isDragging = false;
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        this.selectedBuilding = null;
        this.showBuildingInfo = false;
        this.hoveredBuilding = null;
        this.message = '';
        this.messageTimer = null;
        
        // Монеты и уровень
        this.coins = 0;
        this.level = 1;
        
        this.init();
        this.setupControls();
        this.setupEventListeners();
        this.loadUserData();
    }
    
    // Инициализация
    init() {
        this.canvas.width = 800;
        this.canvas.height = 500;
        this.draw();
    }
    
    // Загрузка данных пользователя
    async loadUserData() {
        try {
            // Загружаем кампус
            const campusRes = await fetch(`${API_URL}/campus`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (campusRes.ok) {
                const data = await campusRes.json();
                if (data.buildings) {
                    this.buildings = JSON.parse(data.buildings);
                }
            }
            
            // Загружаем информацию о пользователе
            const userRes = await fetch(`${API_URL}/user`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (userRes.ok) {
                const user = await userRes.json();
                this.coins = user.campus_coins || 0;
                this.level = user.campus_level || 1;
                this.playerX = user.last_position_x || 400;
                this.playerY = user.last_position_y || 250;
            }
            
            this.draw();
            this.showMessage('✅ Кампус загружен! Кликай по зданиям');
            
        } catch (error) {
            console.error('Error loading campus:', error);
            this.showMessage('❌ Ошибка загрузки', 3000);
        }
    }
    
    // Сохранение позиции игрока
    async savePlayerPosition() {
        try {
            await fetch(`${API_URL}/campus/move`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                },
                body: JSON.stringify({ x: this.playerX, y: this.playerY })
            });
        } catch (error) {
            console.error('Error saving position:', error);
        }
    }
    
    // Отрисовка всего
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.save();
        this.ctx.translate(this.cameraX, this.cameraY);
        this.ctx.scale(this.zoom, this.zoom);
        
        // Фон
        this.drawGrass();
        this.drawPaths();
        this.drawTrees();
        
        // Здания
        Object.values(this.buildings).forEach(building => {
            this.drawBuilding(building);
        });
        
        // Игрок
        this.drawPlayer();
        
        this.ctx.restore();
        
        // UI поверх всего
        this.drawUI();
    }
    
    // Трава с деталями
    drawGrass() {
        // Основной фон
        this.ctx.fillStyle = '#7CCD7C';
        this.ctx.fillRect(0, 0, this.canvas.width / this.zoom, this.canvas.height / this.zoom);
        
        // Текстура травы
        this.ctx.fillStyle = '#5CB85C';
        for (let i = 0; i < 200; i++) {
            let x = Math.random() * (this.canvas.width / this.zoom);
            let y = Math.random() * (this.canvas.height / this.zoom);
            this.ctx.beginPath();
            this.ctx.arc(x, y, 2 + Math.random() * 3, 0, Math.PI * 2);
            this.ctx.fill();
        }
        
        // Цветочки
        this.ctx.fillStyle = '#FFB6C1';
        for (let i = 0; i < 30; i++) {
            let x = Math.random() * (this.canvas.width / this.zoom);
            let y = Math.random() * (this.canvas.height / this.zoom);
            this.ctx.beginPath();
            this.ctx.arc(x, y, 2, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    // Дорожки
    drawPaths() {
        this.ctx.strokeStyle = '#DEB887';
        this.ctx.lineWidth = 15;
        this.ctx.lineCap = 'round';
        
        // Главная дорога
        this.ctx.beginPath();
        this.ctx.moveTo(100, 200);
        this.ctx.lineTo(700, 200);
        this.ctx.stroke();
        
        // Дорожка к общежитию
        this.ctx.beginPath();
        this.ctx.moveTo(350, 200);
        this.ctx.lineTo(350, 400);
        this.ctx.stroke();
        
        // Дорожка к лаборатории
        this.ctx.beginPath();
        this.ctx.moveTo(150, 250);
        this.ctx.lineTo(100, 350);
        this.ctx.stroke();
    }
    
    // Деревья
    drawTrees() {
        const trees = [
            [50, 50], [750, 50], [50, 450], [750, 450],
            [150, 50], [650, 50], [50, 150], [750, 350]
        ];
        
        trees.forEach(([x, y]) => {
            // Ствол
            this.ctx.fillStyle = '#8B4513';
            this.ctx.fillRect(x, y, 15, 30);
            
            // Крона
            this.ctx.fillStyle = '#228B22';
            this.ctx.beginPath();
            this.ctx.arc(x + 7, y - 10, 20, 0, Math.PI * 2);
            this.ctx.fill();
        });
    }
    
    // Рисуем здание
    drawBuilding(building) {
        const x = building.x;
        const y = building.y;
        const w = building.width;
        const h = building.height;
        
        // Тень
        this.ctx.fillStyle = 'rgba(0,0,0,0.2)';
        this.ctx.fillRect(x + 5, y + 5, w, h);
        
        // Стены
        this.ctx.fillStyle = building.unlocked ? building.color : '#666';
        this.ctx.fillRect(x, y, w, h);
        
        // Крыша
        this.ctx.fillStyle = building.unlocked ? '#8B4513' : '#444';
        this.ctx.beginPath();
        this.ctx.moveTo(x - 10, y);
        this.ctx.lineTo(x + w/2, y - 30);
        this.ctx.lineTo(x + w + 10, y);
        this.ctx.fill();
        
        // Дверь
        this.ctx.fillStyle = building.unlocked ? '#5D3A1A' : '#333';
        this.ctx.fillRect(x + w/2 - 10, y + h - 25, 20, 25);
        
        // Ручка
        this.ctx.fillStyle = '#FFD700';
        this.ctx.beginPath();
        this.ctx.arc(x + w/2 + 5, y + h - 15, 2, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Окна (если разблокировано)
        if (building.unlocked) {
            this.ctx.fillStyle = '#FFD700';
            for (let i = 0; i < 3; i++) {
                this.ctx.fillRect(x + 15 + i * 20, y + 25, 10, 10);
            }
        }
        
        // Иконка
        this.ctx.font = '30px Arial';
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(building.icon, x + w/2 - 15, y - 40);
        
        // Название
        this.ctx.font = '12px Arial';
        this.ctx.fillStyle = 'white';
        this.ctx.fillText(building.name, x + 5, y - 5);
        
        // Подсветка при наведении
        if (this.hoveredBuilding === building.id) {
            this.ctx.strokeStyle = 'gold';
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
        }
        
        // Цена, если заблокировано
        if (!building.unlocked && building.unlockCost) {
            this.ctx.font = '14px Arial';
            this.ctx.fillStyle = 'gold';
            this.ctx.fillText(`💰 ${building.unlockCost}`, x + w/2 - 20, y + h/2);
        }
    }
    
    // Рисуем игрока
    drawPlayer() {
        const x = this.playerX;
        const y = this.playerY;
        
        // Тень
        this.ctx.fillStyle = 'rgba(0,0,0,0.2)';
        this.ctx.beginPath();
        this.ctx.ellipse(x, y + 20, 18, 5, 0, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Тело
        this.ctx.fillStyle = '#4169E1';
        this.ctx.beginPath();
        this.ctx.arc(x, y - 5, 18, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Глаза
        this.ctx.fillStyle = 'white';
        this.ctx.beginPath();
        this.ctx.arc(x - 6, y - 12, 4, 0, Math.PI * 2);
        this.ctx.arc(x + 6, y - 12, 4, 0, Math.PI * 2);
        this.ctx.fill();
        
        this.ctx.fillStyle = '#000';
        this.ctx.beginPath();
        this.ctx.arc(x - 6, y - 12, 2, 0, Math.PI * 2);
        this.ctx.arc(x + 6, y - 12, 2, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Рюкзак
        this.ctx.fillStyle = '#8B4513';
        this.ctx.fillRect(x + 15, y - 10, 12, 18);
        
        // Имя над игроком
        this.ctx.font = '14px Arial';
        this.ctx.fillStyle = 'white';
        this.ctx.strokeStyle = '#000';
        this.ctx.lineWidth = 3;
        this.ctx.strokeText('👤 Ты', x - 25, y - 40);
        this.ctx.fillText('👤 Ты', x - 25, y - 40);
    }
    
    // Рисуем интерфейс
    drawUI() {
        // Информация о здании при наведении
        if (this.hoveredBuilding && this.buildings[this.hoveredBuilding]) {
            const b = this.buildings[this.hoveredBuilding];
            this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
            this.ctx.fillRect(10, 10, 250, 80);
            
            this.ctx.fillStyle = 'white';
            this.ctx.font = 'bold 16px Arial';
            this.ctx.fillText(b.name, 20, 35);
            
            this.ctx.font = '12px Arial';
            this.ctx.fillText(b.description || 'Кликни, чтобы войти', 20, 60);
            
            if (!b.unlocked && b.unlockCost) {
                this.ctx.fillStyle = 'gold';
                this.ctx.fillText(`💰 Стоимость: ${b.unlockCost} монет`, 20, 80);
            }
        }
        
        // Сообщение
        if (this.message) {
            this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
            this.ctx.fillRect(250, 430, 300, 40);
            
            this.ctx.fillStyle = 'white';
            this.ctx.font = '14px Arial';
            this.ctx.fillText(this.message, 270, 455);
        }
        
        // Статистика
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(620, 10, 170, 60);
        
        this.ctx.fillStyle = 'gold';
        this.ctx.font = 'bold 16px Arial';
        this.ctx.fillText(`💰 ${this.coins} монет`, 640, 35);
        
        this.ctx.fillStyle = '#4CAF50';
        this.ctx.fillText(`📊 Уровень ${this.level}`, 640, 60);
    }
    
    // Показать сообщение
    showMessage(text, duration = 3000) {
        this.message = text;
        if (this.messageTimer) clearTimeout(this.messageTimer);
        this.messageTimer = setTimeout(() => {
            this.message = '';
            this.draw();
        }, duration);
        this.draw();
    }
    
    // Настройка кнопок
    setupControls() {
        document.getElementById('zoomInBtn')?.addEventListener('click', () => {
            this.zoom = Math.min(this.zoom + 0.2, this.maxZoom);
            this.draw();
        });
        
        document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
            this.zoom = Math.max(this.zoom - 0.2, this.minZoom);
            this.draw();
        });
        
        document.getElementById('resetViewBtn')?.addEventListener('click', () => {
            this.cameraX = 0;
            this.cameraY = 0;
            this.zoom = 1;
            this.draw();
        });
    }
    
    // Настройка событий мыши
    setupEventListeners() {
        // Перемещение камеры
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
            this.canvas.style.cursor = 'grabbing';
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = (e.clientX - rect.left - this.cameraX) / this.zoom;
            const mouseY = (e.clientY - rect.top - this.cameraY) / this.zoom;
            
            // Проверяем наведение на здания
            let hovered = null;
            Object.entries(this.buildings).forEach(([id, b]) => {
                if (mouseX >= b.x && mouseX <= b.x + b.width &&
                    mouseY >= b.y && mouseY <= b.y + b.height) {
                    hovered = id;
                }
            });
            
            if (hovered !== this.hoveredBuilding) {
                this.hoveredBuilding = hovered;
                this.draw();
            }
            
            if (this.isDragging) {
                const dx = e.clientX - this.lastMouseX;
                const dy = e.clientY - this.lastMouseY;
                
                this.cameraX += dx;
                this.cameraY += dy;
                
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
                
                this.draw();
            }
        });
        
        this.canvas.addEventListener('mouseup', () => {
            this.isDragging = false;
            this.canvas.style.cursor = 'crosshair';
        });
        
        // Клик по зданиям
        this.canvas.addEventListener('click', (e) => {
            if (this.isDragging) return;
            
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = (e.clientX - rect.left - this.cameraX) / this.zoom;
            const mouseY = (e.clientY - rect.top - this.cameraY) / this.zoom;
            
            // Проверяем клик по зданиям
            Object.entries(this.buildings).forEach(([id, building]) => {
                if (mouseX >= building.x && mouseX <= building.x + building.width &&
                    mouseY >= building.y && mouseY <= building.y + building.height) {
                    
                    if (building.unlocked) {
                        this.enterBuilding(building);
                    } else {
                        this.tryUnlockBuilding(building);
                    }
                }
            });
            
            // Проверяем клик по игроку (перемещение)
            const distToPlayer = Math.sqrt(
                Math.pow(mouseX - this.playerX, 2) + 
                Math.pow(mouseY - this.playerY, 2)
            );
            
            if (distToPlayer < 30) {
                this.showMessage('🎮 Это ты! Перетащи камеру, чтобы осмотреться');
            }
        });
        
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.1 : 0.1;
            this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom + delta));
            this.draw();
        });
    }
    
    // Вход в здание
    enterBuilding(building) {
        this.showMessage(`🚪 Входим в ${building.name}...`);
        
        // Переход на соответствующую страницу
        setTimeout(() => {
            if (building.habitType === 'study' || building.habitType === 'sport' || building.habitType === 'sleep') {
                showPage('habits');
            } else if (building.habitType === 'achievements') {
                showPage('achievements');
            }
        }, 500);
    }
    
    // Попытка разблокировать здание
    async tryUnlockBuilding(building) {
        if (!building.unlockCost) {
            this.showMessage('❌ Это здание пока нельзя открыть');
            return;
        }
        
        if (this.coins < building.unlockCost) {
            this.showMessage(`❌ Нужно ${building.unlockCost} монет! У тебя ${this.coins}`);
            return;
        }
        
        if (confirm(`Открыть ${building.name} за ${building.unlockCost} монет?`)) {
            try {
                const response = await fetch(`${API_URL}/campus/unlock-building`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${this.token}`
                    },
                    body: JSON.stringify({ buildingId: building.id })
                });
                
                if (response.ok) {
                    const data = await response.json();
                    this.buildings = data.buildings;
                    this.coins -= building.unlockCost;
                    this.showMessage(`🎉 Здание открыто!`, 3000);
                    this.draw();
                    
                    // Обновляем данные пользователя
                    loadUserData();
                } else {
                    const error = await response.json();
                    this.showMessage(`❌ ${error.error || 'Ошибка'}`);
                }
            } catch (error) {
                console.error('Error unlocking:', error);
                this.showMessage('❌ Ошибка соединения');
            }
        }
    }
}

// Инициализация
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('campusCanvas')) {
        // Ждем авторизации
        setTimeout(() => {
            if (localStorage.getItem('authToken')) {
                window.campus = new VirtualCampus('campusCanvas');
            }
        }, 1000);
    }
});