(() => {
    'use strict';

    const WIDTH = 960;
    const HEIGHT = 540;
    const GROUND = 438;
    const ATTACKS = {
        punch: { startup: 0.08, active: 0.09, recovery: 0.16, damage: 7, range: 78, energy: 7, knockback: 18 },
        kick: { startup: 0.16, active: 0.11, recovery: 0.24, damage: 12, range: 102, energy: 12, knockback: 28 },
        special: { startup: 0.24, active: 0.16, recovery: 0.34, damage: 22, range: 126, energy: 30, knockback: 46, heavy: true }
    };
    const WEAPONS = [
        { id: 'street', name: 'Боккен ученика', price: 0, damage: 1, color: '#d6b36a', description: 'Деревянный меч для первого шага по пути воина.' },
        { id: 'neon', name: 'Катана «Алый рассвет»', price: 100, damage: 1.2, color: '#c65b47', description: 'Закалённая катана с уроном на 20% больше.' },
        { id: 'eclipse', name: 'Одати «Лунный клинок»', price: 220, damage: 1.45, color: '#a9b7c9', description: 'Редкое одати с уроном на 45% больше.' }
    ];
    const ARMORS = [
        { id: 'cloth', name: 'Простой хакама', price: 0, health: 0, reduction: 0, color: '#a99f8d', description: 'Лёгкая одежда воина без штрафов к скорости.' },
        { id: 'iron', name: 'Дзямбура ёрой', price: 120, health: 20, reduction: 0.1, color: '#c59b52', description: '+20 здоровья и снижение входящего урона на 10%.' },
        { id: 'lunar', name: 'О-ёрой «Луна»', price: 240, health: 40, reduction: 0.2, color: '#b7c5d4', description: '+40 здоровья и снижение входящего урона на 20%.' }
    ];
    const TECHNIQUES = [
        { id: 'double_punch', name: 'Двойной камень', sequence: ['punch', 'punch'], price: 70, damage: 15, energy: 10, startup: 0.12, active: 0.12, recovery: 0.22, range: 92, knockback: 24, color: '#e7d6a7', heavy: true, description: 'Два быстрых удара в одной цепочке.' },
        { id: 'moon_kick', name: 'Лунный полёт', sequence: ['kick', 'punch'], price: 140, damage: 21, energy: 18, startup: 0.18, active: 0.14, recovery: 0.26, range: 112, knockback: 34, color: '#c65b47', heavy: true, description: 'Разворот ногой с финальным ударом рукой.' },
        { id: 'shadow_break', name: 'Разрыв тени', sequence: ['punch', 'kick', 'special'], price: 220, damage: 34, energy: 28, startup: 0.26, active: 0.18, recovery: 0.34, range: 140, knockback: 52, color: '#a9b7c9', heavy: true, description: 'Длинная цепочка с мощным финальным ударом.' }
    ];
    const OPPONENTS = [
        { id: 'rookie', name: 'Ученик', title: 'Двор провинции', health: 80, damage: 0.8, reward: 70, ai: 0.75, mapX: 12, mapY: 68, color: '#d8c49a', description: 'Быстрый ученик с непостоянной защитой. Первый шаг по пути воина.' },
        { id: 'ronin', name: 'Ронин', title: 'Хранитель моста', health: 100, damage: 1, reward: 100, ai: 1, mapX: 36, mapY: 35, color: '#c65b47', requires: 'rookie', description: 'Сбалансированный ронин, который умеет вовремя блокировать.' },
        { id: 'nightblade', name: 'Ниндзя', title: 'Тень бамбука', health: 120, damage: 1.15, reward: 150, ai: 1.15, mapX: 62, mapY: 66, color: '#7f9bb3', requires: 'ronin', description: 'Агрессивный ниндзя с сильными ударами и быстрой реакцией.' },
        { id: 'sovereign', name: 'Сёгун', title: 'Трон финальной арены', health: 145, damage: 1.3, reward: 240, ai: 1.3, mapX: 86, mapY: 28, color: '#e0b45c', requires: 'nightblade', description: 'Финальный сёгун с максимальным здоровьем и агрессией.' }
    ];

    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const duration = attack => attack.startup + attack.active + attack.recovery;
    const findItem = (items, id) => items.find(item => item.id === id);
    const isStrike = action => Object.prototype.hasOwnProperty.call(ATTACKS, action);
    const defaultProgress = () => ({
        coins: 120,
        unlocked: ['rookie'],
        defeated: [],
        weapons: ['street'],
        armors: ['cloth'],
        weapon: 'street',
        armor: 'cloth',
        techniques: [],
        selectedOpponent: 'rookie'
    });

    class Fighter {
        constructor(x, facing, label) {
            this.x = x;
            this.y = GROUND;
            this.vy = 0;
            this.facing = facing;
            this.label = label;
            this.maxHealth = 100;
            this.health = 100;
            this.energy = 100;
            this.damageMultiplier = 1;
            this.damageReduction = 0;
            this.speed = 220;
            this.aiLevel = 1;
            this.weapon = WEAPONS[0];
            this.armor = ARMORS[0];
            this.color = null;
            this.action = null;
            this.currentAttack = null;
            this.technique = null;
            this.actionTime = 0;
            this.hitDone = false;
            this.hitstun = 0;
            this.blocking = false;
            this.grounded = true;
            this.flash = 0;
            this.moveDirection = 0;
        }
    }

    class FightModel {
        constructor() {
            this.reset();
        }

        reset() {
            this.player = new Fighter(280, 1, 'ТЫ');
            this.enemy = new Fighter(680, -1, 'САМУРАЙ');
            this.input = { left: false, right: false, block: false };
            this.aiInput = { left: false, right: false, block: false };
            this.state = 'menu';
            this.timeLeft = 60;
            this.elapsed = 0;
            this.aiClock = 0;
            this.winner = null;
            this.events = [];
            this.currentOpponent = null;
            this.learnedTechniques = new Set();
            this.comboSequence = [];
            this.comboTimer = 0;
            this.queuedStrike = null;
            this.hitStop = 0;
        }

        start(options = {}) {
            this.reset();
            const weapon = findItem(WEAPONS, options.weapon) || WEAPONS[0];
            const armor = findItem(ARMORS, options.armor) || ARMORS[0];
            const opponent = findItem(OPPONENTS, options.opponent) || null;
            this.player.weapon = weapon;
            this.player.armor = armor;
            this.player.color = weapon.color;
            this.player.damageMultiplier = weapon.damage;
            this.player.damageReduction = armor.reduction;
            this.player.maxHealth = 100 + armor.health;
            this.player.health = this.player.maxHealth;
            this.enemy.label = opponent ? opponent.name : 'САМУРАЙ';
            this.enemy.color = opponent ? opponent.color : '#c65b47';
            this.enemy.maxHealth = opponent ? opponent.health : 100;
            this.enemy.health = this.enemy.maxHealth;
            this.enemy.damageMultiplier = opponent ? opponent.damage : 1;
            this.enemy.aiLevel = opponent ? opponent.ai : 1;
            this.enemy.speed = 190 + 35 * this.enemy.aiLevel;
            this.enemy.weapon = opponent ? WEAPONS[OPPONENTS.indexOf(opponent) % WEAPONS.length] : WEAPONS[0];
            this.enemy.armor = opponent ? ARMORS[OPPONENTS.indexOf(opponent) % ARMORS.length] : ARMORS[0];
            this.currentOpponent = opponent;
            this.learnedTechniques = new Set(Array.isArray(options.techniques) ? options.techniques : []);
            this.state = 'playing';
        }

        pause() {
            if (this.state === 'playing') {
                this.state = 'paused';
            } else if (this.state === 'paused') {
                this.state = 'playing';
            }
        }

        setControl(action, pressed) {
            if (action === 'left' || action === 'right' || action === 'block') {
                this.input[action] = pressed;
            }
            if (pressed && (action === 'jump' || isStrike(action))) {
                return this.press(action);
            }
            return false;
        }

        press(action) {
            if (this.state !== 'playing') {
                return false;
            }
            if (action === 'jump') {
                return this.tryJump(this.player);
            }
            if (isStrike(action)) {
                return this.pressPlayerStrike(action);
            }
            return false;
        }

        pressPlayerStrike(action) {
            if (this.player.hitstun > 0 || this.player.blocking) {
                return false;
            }
            const now = this.elapsed;
            this.comboSequence = this.comboSequence.filter(entry => now - entry.time <= 0.7);
            this.comboSequence.push({ action, time: now });
            this.comboTimer = 0.7;
            const technique = this.findTechnique();
            if (technique) {
                this.comboSequence = [];
                this.comboTimer = 0;
                return this.tryTechnique(this.player, this.enemy, technique);
            }
            if (this.player.action) {
                this.queuedStrike = action;
                return true;
            }
            return this.tryAttack(this.player, this.enemy, action);
        }

        findTechnique() {
            const actions = this.comboSequence.map(entry => entry.action);
            return TECHNIQUES.find(technique => {
                if (!this.learnedTechniques.has(technique.id) || actions.length < technique.sequence.length) {
                    return false;
                }
                const offset = actions.length - technique.sequence.length;
                return technique.sequence.every((action, index) => actions[offset + index] === action);
            }) || null;
        }

        tryJump(fighter) {
            if (fighter.hitstun > 0 || fighter.action || fighter.blocking || !fighter.grounded) {
                return false;
            }
            fighter.vy = -430;
            fighter.grounded = false;
            this.emit('jump', fighter.x, fighter.y, '#94a3b8', 0.25);
            return true;
        }

        tryAttack(attacker, defender, name) {
            const attack = ATTACKS[name];
            if (!attack || attacker.hitstun > 0 || attacker.action || attacker.blocking || attacker.energy < attack.energy) {
                return false;
            }
            attacker.energy -= attack.energy;
            attacker.action = name;
            attacker.currentAttack = attack;
            attacker.technique = null;
            attacker.actionTime = 0;
            attacker.hitDone = false;
            attacker.facing = defender.x >= attacker.x ? 1 : -1;
            this.emit('swing', attacker.x, attacker.y - 70, attacker.color || '#67e8f9', 0.2);
            return true;
        }

        tryTechnique(attacker, defender, technique) {
            if (attacker.hitstun > 0 || attacker.blocking || attacker.energy < technique.energy) {
                return false;
            }
            attacker.energy -= technique.energy;
            attacker.action = `tech:${technique.id}`;
            attacker.currentAttack = technique;
            attacker.technique = technique;
            attacker.actionTime = 0;
            attacker.hitDone = false;
            attacker.facing = defender.x >= attacker.x ? 1 : -1;
            if (attacker === this.player) {
                this.queuedStrike = null;
            }
            this.emit('technique', attacker.x, attacker.y - 90, technique.color, 0.7, { name: technique.name });
            return true;
        }

        update(dt) {
            if (this.state !== 'playing') {
                return;
            }
            dt = clamp(dt, 0, 0.04);
            if (this.hitStop > 0) {
                this.hitStop = Math.max(0, this.hitStop - dt);
                return;
            }
            this.elapsed += dt;
            this.timeLeft = Math.max(0, this.timeLeft - dt);
            if (this.comboTimer > 0) {
                this.comboTimer = Math.max(0, this.comboTimer - dt);
                if (this.comboTimer === 0) {
                    this.comboSequence = [];
                }
            }
            this.updateTimers(this.player, dt);
            this.updateTimers(this.enemy, dt);
            this.updateAI(dt);
            this.updateFighter(this.player, this.enemy, dt, this.input);
            this.updateFighter(this.enemy, this.player, dt, this.aiInput);
            this.updatePhysics(this.player, dt);
            this.updatePhysics(this.enemy, dt);
            this.events.forEach(event => {
                if (event.life !== undefined) {
                    event.life -= dt;
                }
            });
            this.events = this.events.filter(event => event.life === undefined || event.life > 0);
            if (this.player.health <= 0 || this.enemy.health <= 0 || this.timeLeft <= 0) {
                this.finish();
            }
        }

        updateTimers(fighter, dt) {
            fighter.hitstun = Math.max(0, fighter.hitstun - dt);
            fighter.flash = Math.max(0, fighter.flash - dt);
            if (!fighter.action && !fighter.blocking && fighter.hitstun <= 0) {
                fighter.energy = Math.min(100, fighter.energy + 17 * dt);
            }
        }

        updateFighter(fighter, opponent, dt, input) {
            if (fighter.action) {
                fighter.blocking = false;
                fighter.moveDirection = 0;
                this.advanceAttack(fighter, opponent, dt);
                return;
            }
            if (fighter.hitstun > 0) {
                fighter.blocking = false;
                fighter.moveDirection = 0;
                return;
            }
            fighter.facing = opponent.x >= fighter.x ? 1 : -1;
            fighter.blocking = input.block === true && fighter.energy > 0;
            if (!fighter.blocking) {
                const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
                fighter.moveDirection = direction;
                fighter.x = clamp(fighter.x + direction * fighter.speed * dt, 42, WIDTH - 42);
            } else {
                fighter.moveDirection = 0;
            }
        }

        advanceAttack(fighter, opponent, dt) {
            const attack = fighter.currentAttack;
            if (!attack) {
                fighter.action = null;
                return;
            }
            fighter.actionTime += dt;
            const activeStart = attack.startup;
            const activeEnd = attack.startup + attack.active;
            if (!fighter.hitDone && fighter.actionTime >= activeStart && fighter.actionTime <= activeEnd && this.inRange(fighter, opponent, attack)) {
                fighter.hitDone = true;
                this.applyHit(fighter, opponent, attack);
            }
            if (fighter.actionTime >= duration(attack)) {
                fighter.action = null;
                fighter.currentAttack = null;
                fighter.technique = null;
                fighter.actionTime = 0;
                if (fighter === this.player && this.queuedStrike) {
                    const next = this.queuedStrike;
                    this.queuedStrike = null;
                    this.tryAttack(fighter, opponent, next);
                }
            }
        }

        inRange(attacker, defender, attack) {
            const distance = (defender.x - attacker.x) * attacker.facing;
            return distance >= -12 && distance <= attack.range && Math.abs(defender.y - attacker.y) < 105;
        }

        applyHit(attacker, defender, attack) {
            const blocked = defender.blocking && defender.hitstun <= 0 && !defender.action && defender.energy > 0;
            const hitX = (attacker.x + defender.x) / 2;
            const hitY = defender.y - 72;
            const rawDamage = attack.damage * attacker.damageMultiplier;
            const mitigation = 1 - defender.damageReduction;
            if (blocked) {
                const chipDamage = Math.max(1, rawDamage * 0.18 * mitigation);
                defender.health = Math.max(0, defender.health - chipDamage);
                defender.energy = Math.max(0, defender.energy - rawDamage * 1.4);
                defender.hitstun = 0.12;
                defender.x = clamp(defender.x + attacker.facing * attack.knockback * 0.25, 42, WIDTH - 42);
                this.emit('block', hitX, hitY, '#a78bfa', 0.35, { damage: Math.round(chipDamage) });
                if (defender.energy <= 0) {
                    defender.hitstun = 0.55;
                    defender.blocking = false;
                    this.emit('break', hitX, hitY, '#fbbf24', 0.5);
                }
            } else {
                const damage = Math.max(1, rawDamage * mitigation);
                defender.health = Math.max(0, defender.health - damage);
                defender.hitstun = attack.heavy ? 0.46 : 0.24;
                defender.action = null;
                defender.currentAttack = null;
                defender.technique = null;
                defender.actionTime = 0;
                defender.blocking = false;
                defender.flash = 0.16;
                defender.x = clamp(defender.x + attacker.facing * attack.knockback, 42, WIDTH - 42);
                if (defender === this.player) {
                    this.queuedStrike = null;
                    this.comboSequence = [];
                    this.comboTimer = 0;
                }
                this.emit('hit', hitX, hitY, attacker.color || '#f0abfc', 0.4, { damage: Math.round(damage) });
            }
            this.hitStop = Math.max(this.hitStop, attack.heavy ? 0.075 : 0.035);
            attacker.energy = Math.min(100, attacker.energy + 4);
        }

        updatePhysics(fighter, dt) {
            if (!fighter.grounded || fighter.vy < 0) {
                fighter.y += fighter.vy * dt;
                fighter.vy += 1100 * dt;
                if (fighter.y >= GROUND) {
                    fighter.y = GROUND;
                    fighter.vy = 0;
                    fighter.grounded = true;
                    this.emit('land', fighter.x, GROUND, '#b7a98c', 0.35);
                }
            }
            fighter.x = clamp(fighter.x, 42, WIDTH - 42);
        }

        updateAI(dt) {
            const enemy = this.enemy;
            const player = this.player;
            const aiLevel = enemy.aiLevel || 1;
            if (enemy.action || enemy.hitstun > 0) {
                this.aiInput.left = false;
                this.aiInput.right = false;
                this.aiInput.block = false;
                return;
            }
            this.aiClock -= dt;
            if (this.aiClock > 0) {
                return;
            }
            this.aiClock = (0.12 + Math.random() * 0.18) / aiLevel;
            this.aiInput.left = false;
            this.aiInput.right = false;
            this.aiInput.block = false;
            const distance = Math.abs(player.x - enemy.x);
            if (player.action && distance < 155 && Math.random() < Math.min(0.9, 0.62 * aiLevel)) {
                this.aiInput.block = true;
                return;
            }
            if (distance > 145) {
                if (player.x > enemy.x) {
                    this.aiInput.right = true;
                } else {
                    this.aiInput.left = true;
                }
                if (distance > 230 && Math.random() < 0.08 * aiLevel) {
                    this.tryJump(enemy);
                }
                return;
            }
            if (distance < 72 && Math.random() < 0.35) {
                if (player.x > enemy.x) {
                    this.aiInput.left = true;
                } else {
                    this.aiInput.right = true;
                }
                return;
            }
            if (distance < 122 && Math.random() < Math.min(0.95, 0.72 * aiLevel)) {
                const name = enemy.energy >= ATTACKS.special.energy && Math.random() < 0.22
                    ? 'special'
                    : Math.random() < 0.52 ? 'punch' : 'kick';
                this.tryAttack(enemy, player, name);
            }
        }

        finish() {
            if (this.state !== 'playing') {
                return;
            }
            const playerDown = this.player.health <= 0;
            const enemyDown = this.enemy.health <= 0;
            const playerRatio = this.player.health / this.player.maxHealth;
            const enemyRatio = this.enemy.health / this.enemy.maxHealth;
            if (playerDown && enemyDown) {
                this.winner = 'draw';
            } else if (enemyDown) {
                this.winner = 'player';
            } else if (playerDown) {
                this.winner = 'enemy';
            } else if (Math.abs(playerRatio - enemyRatio) < 0.001) {
                this.winner = 'draw';
            } else {
                this.winner = playerRatio > enemyRatio ? 'player' : 'enemy';
            }
            this.state = 'gameover';
            this.emit('end', WIDTH / 2, 190, this.winner === 'player' ? '#67e8f9' : '#a78bfa', 1);
        }

        emit(type, x, y, color, life, data) {
            this.events.push(Object.assign({ type, x, y, color, life, heard: false }, data || {}));
        }
    }

    class ArenaApp {
        constructor() {
            this.canvas = document.getElementById('game');
            this.ctx = this.canvas.getContext('2d');
            this.menuScreen = document.getElementById('menu-screen');
            this.menuViews = {
                map: document.getElementById('map-view'),
                shop: document.getElementById('shop-view'),
                techniques: document.getElementById('techniques-view')
            };
            this.mapNodes = document.getElementById('map-nodes');
            this.shopContent = document.getElementById('shop-content');
            this.techniquesContent = document.getElementById('techniques-content');
            this.coinsLabel = document.getElementById('coins-label');
            this.opponentName = document.getElementById('opponent-name');
            this.opponentTitle = document.getElementById('opponent-title');
            this.opponentDescription = document.getElementById('opponent-description');
            this.opponentStats = document.getElementById('opponent-stats');
            this.fightButton = document.getElementById('fight-button');
            this.overlay = document.getElementById('overlay');
            this.overlayTitle = document.getElementById('overlay-title');
            this.overlayText = document.getElementById('overlay-text');
            this.overlayButton = document.getElementById('overlay-button');
            this.overlaySecondary = document.getElementById('overlay-secondary');
            this.pauseButton = document.getElementById('pause-button');
            this.touchControls = document.getElementById('touch-controls');
            this.comboStatus = document.getElementById('combo-status');
            this.progress = this.loadProgress();
            this.selectedOpponent = this.progress.selectedOpponent;
            this.model = new FightModel();
            this.overlayMode = 'result';
            this.lastTime = 0;
            this.audioContext = null;
            this.shake = 0;
            this.visualTime = 0;
            this.bindEvents();
            this.resize();
            this.showMap();
            window.nightRingPause = () => this.pause();
            this.frame = this.frame.bind(this);
            requestAnimationFrame(this.frame);
        }

        loadProgress() {
            try {
                const saved = JSON.parse(window.localStorage.getItem('nightRingProgress') || 'null');
                return this.normalizeProgress(saved || {});
            } catch (error) {
                return defaultProgress();
            }
        }

        normalizeProgress(raw) {
            const base = defaultProgress();
            const progress = Object.assign(base, raw && typeof raw === 'object' ? raw : {});
            ['unlocked', 'defeated', 'weapons', 'armors', 'techniques'].forEach(key => {
                if (!Array.isArray(progress[key])) {
                    progress[key] = base[key];
                }
            });
            progress.coins = Math.max(0, Number(progress.coins) || 0);
            progress.weapons = progress.weapons.filter(id => findItem(WEAPONS, id));
            progress.armors = progress.armors.filter(id => findItem(ARMORS, id));
            progress.techniques = progress.techniques.filter(id => findItem(TECHNIQUES, id));
            progress.unlocked = progress.unlocked.filter(id => findItem(OPPONENTS, id));
            progress.defeated = progress.defeated.filter(id => findItem(OPPONENTS, id));
            if (!progress.unlocked.includes('rookie')) {
                progress.unlocked.unshift('rookie');
            }
            if (!progress.weapons.includes('street')) {
                progress.weapons.unshift('street');
            }
            if (!progress.armors.includes('cloth')) {
                progress.armors.unshift('cloth');
            }
            if (!progress.weapons.includes(progress.weapon)) {
                progress.weapon = 'street';
            }
            if (!progress.armors.includes(progress.armor)) {
                progress.armor = 'cloth';
            }
            if (!progress.unlocked.includes(progress.selectedOpponent)) {
                progress.selectedOpponent = progress.unlocked[0];
            }
            return progress;
        }

        saveProgress() {
            try {
                window.localStorage.setItem('nightRingProgress', JSON.stringify(this.progress));
            } catch (error) {
                return;
            }
        }

        bindEvents() {
            document.querySelectorAll('[data-menu]').forEach(button => {
                button.addEventListener('click', () => this.showMenuView(button.dataset.menu));
            });
            this.mapNodes.addEventListener('click', event => {
                const button = event.target.closest('[data-opponent]');
                if (!button || button.disabled) {
                    return;
                }
                this.selectedOpponent = button.dataset.opponent;
                this.progress.selectedOpponent = this.selectedOpponent;
                this.saveProgress();
                this.renderMap();
            });
            this.fightButton.addEventListener('click', () => this.startFight());
            this.shopContent.addEventListener('click', event => {
                const button = event.target.closest('button');
                if (!button) {
                    return;
                }
                if (button.dataset.buy) {
                    this.buyItem(button.dataset.kind, button.dataset.buy);
                } else if (button.dataset.equip) {
                    this.equipItem(button.dataset.kind, button.dataset.equip);
                }
            });
            this.techniquesContent.addEventListener('click', event => {
                const button = event.target.closest('[data-learn]');
                if (button) {
                    this.learnTechnique(button.dataset.learn);
                }
            });
            this.overlayButton.addEventListener('click', () => {
                this.initAudio();
                if (this.overlayMode === 'paused') {
                    this.model.pause();
                    this.hideOverlay();
                } else {
                    this.returnToMap();
                }
            });
            this.overlaySecondary.addEventListener('click', () => {
                this.initAudio();
                if (this.overlayMode === 'paused') {
                    this.returnToMap();
                } else {
                    this.startFight();
                }
            });
            this.pauseButton.addEventListener('click', () => this.pause());
            document.querySelectorAll('[data-control]').forEach(button => {
                const action = button.dataset.control;
                const release = event => {
                    event.preventDefault();
                    button.classList.remove('pressed');
                    this.model.setControl(action, false);
                };
                button.addEventListener('pointerdown', event => {
                    event.preventDefault();
                    this.initAudio();
                    button.classList.add('pressed');
                    if (button.setPointerCapture) {
                        button.setPointerCapture(event.pointerId);
                    }
                    this.model.setControl(action, true);
                });
                button.addEventListener('pointerup', release);
                button.addEventListener('pointercancel', release);
                button.addEventListener('pointerleave', release);
            });
            const keyMap = {
                ArrowLeft: 'left', KeyA: 'left',
                ArrowRight: 'right', KeyD: 'right',
                ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
                KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', KeyI: 'special'
            };
            window.addEventListener('keydown', event => {
                const action = keyMap[event.code];
                if (action) {
                    event.preventDefault();
                    if (!event.repeat) {
                        this.initAudio();
                        this.model.setControl(action, true);
                    }
                }
                if (event.code === 'KeyP' || event.code === 'Escape') {
                    event.preventDefault();
                    this.pause();
                }
            });
            window.addEventListener('keyup', event => {
                const action = keyMap[event.code];
                if (action) {
                    event.preventDefault();
                    this.model.setControl(action, false);
                }
            });
            window.addEventListener('resize', () => this.resize());
            window.addEventListener('blur', () => {
                this.model.input.left = false;
                this.model.input.right = false;
                this.model.input.block = false;
            });
        }

        showMap() {
            this.model.reset();
            this.menuScreen.classList.remove('hidden');
            this.overlay.classList.add('hidden');
            this.pauseButton.style.visibility = 'hidden';
            this.touchControls.classList.add('hidden');
            this.comboStatus.classList.add('hidden');
            this.showMenuView('map');
        }

        showMenuView(view) {
            Object.keys(this.menuViews).forEach(name => {
                this.menuViews[name].classList.toggle('hidden', name !== view);
            });
            document.querySelectorAll('[data-menu]').forEach(button => {
                button.classList.toggle('active', button.dataset.menu === view);
            });
            this.renderMenu();
        }

        renderMenu() {
            this.coinsLabel.textContent = String(this.progress.coins);
            this.renderMap();
            this.renderShop();
            this.renderTechniques();
        }

        renderMap() {
            this.mapNodes.innerHTML = OPPONENTS.map((opponent, index) => {
                const unlocked = this.progress.unlocked.includes(opponent.id);
                const defeated = this.progress.defeated.includes(opponent.id);
                const selected = this.selectedOpponent === opponent.id ? ' selected' : '';
                const symbol = !unlocked ? '×' : defeated ? '✓' : String(index + 1);
                return `<button type="button" class="map-node${selected}" data-opponent="${opponent.id}" style="left:${opponent.mapX}%;top:${opponent.mapY}%;--node-color:${opponent.color}" ${unlocked ? '' : 'disabled'}><span class="node-orb">${symbol}</span><span class="node-name">${opponent.name}</span></button>`;
            }).join('');
            const opponent = findItem(OPPONENTS, this.selectedOpponent) || OPPONENTS[0];
            const unlocked = this.progress.unlocked.includes(opponent.id);
            this.opponentName.textContent = opponent.name;
            this.opponentTitle.textContent = opponent.title;
            this.opponentDescription.textContent = opponent.description;
            this.opponentStats.innerHTML = `<span>ЗДОРОВЬЕ<b>${opponent.health}</b></span><span>УРОН<b>×${opponent.damage.toFixed(2)}</b></span><span>НАГРАДА<b>${opponent.reward} ◆</b></span><span>СТАТУС<b>${this.progress.defeated.includes(opponent.id) ? 'ПОБЕЖДЁН' : unlocked ? 'ДОСТУПЕН' : 'ЗАКРЫТ'}</b></span>`;
            this.fightButton.disabled = !unlocked;
            this.fightButton.textContent = unlocked ? 'СРАЖАТЬСЯ' : 'АРЕНА ЗАКРЫТА';
        }

        renderShop() {
            const weapons = WEAPONS.map(item => this.renderEquipmentCard(item, 'weapon')).join('');
            const armors = ARMORS.map(item => this.renderEquipmentCard(item, 'armor')).join('');
            this.shopContent.innerHTML = `<section class="shop-section"><h4>ОРУЖИЕ</h4><div class="card-grid">${weapons}</div></section><section class="shop-section"><h4>БРОНЯ</h4><div class="card-grid">${armors}</div></section>`;
        }

        renderEquipmentCard(item, kind) {
            const collection = kind === 'weapon' ? 'weapons' : 'armors';
            const owned = this.progress[collection].includes(item.id);
            const equipped = this.progress[kind] === item.id;
            const stat = kind === 'weapon' ? `УРОН ×${item.damage.toFixed(2)}` : `+${item.health} ЗДОРОВЬЯ · −${Math.round(item.reduction * 100)}% УРОНА`;
            let action;
            if (owned) {
                action = `<button type="button" data-equip="${item.id}" data-kind="${kind}" ${equipped ? 'disabled' : ''}>${equipped ? 'Экипировано' : 'Экипировать'}</button>`;
            } else {
                action = `<button type="button" data-buy="${item.id}" data-kind="${kind}" ${this.progress.coins < item.price ? 'disabled' : ''}>Купить · ${item.price} ◆</button>`;
            }
            return `<article class="item-card${equipped ? ' equipped' : ''}"><div class="item-top"><span class="item-icon">${kind === 'weapon' ? 'WEAPON' : 'ARMOR'}</span><span class="item-price">${item.price ? `${item.price} ◆` : 'БАЗОВОЕ'}</span></div><h4>${item.name}</h4><p>${item.description}</p><span class="item-stat">${stat}</span>${action}</article>`;
        }

        renderTechniques() {
            this.techniquesContent.innerHTML = `<div class="card-grid">${TECHNIQUES.map(technique => {
                const learned = this.progress.techniques.includes(technique.id);
                const sequence = technique.sequence.map(action => `<span class="sequence-step">${this.strikeLabel(action)}</span>`).join('<span class="sequence-arrow">→</span>');
                return `<article class="technique-card${learned ? ' learned' : ''}"><span class="item-icon">БОЕВОЙ ПРИЁМ</span><h4>${technique.name}</h4><div class="sequence">${sequence}</div><p>${technique.description}</p><span class="item-stat">УРОН ${technique.damage} · ЭНЕРГИЯ ${technique.energy}</span><button type="button" data-learn="${technique.id}" ${learned || this.progress.coins < technique.price ? 'disabled' : ''}>${learned ? 'Изучен' : `Изучить · ${technique.price} ◆`}</button></article>`;
            }).join('')}</div>`;
        }

        strikeLabel(action) {
            return { punch: 'УДАР', kick: 'ПИНОК', special: 'КИ' }[action] || action;
        }

        buyItem(kind, id) {
            const collection = kind === 'weapon' ? 'weapons' : 'armors';
            const items = kind === 'weapon' ? WEAPONS : ARMORS;
            const item = findItem(items, id);
            if (!item || this.progress[collection].includes(id) || this.progress.coins < item.price) {
                return;
            }
            this.progress.coins -= item.price;
            this.progress[collection].push(id);
            this.progress[kind] = id;
            this.saveProgress();
            this.renderMenu();
        }

        equipItem(kind, id) {
            const collection = kind === 'weapon' ? 'weapons' : 'armors';
            if (!this.progress[collection].includes(id)) {
                return;
            }
            this.progress[kind] = id;
            this.saveProgress();
            this.renderMenu();
        }

        learnTechnique(id) {
            const technique = findItem(TECHNIQUES, id);
            if (!technique || this.progress.techniques.includes(id) || this.progress.coins < technique.price) {
                return;
            }
            this.progress.coins -= technique.price;
            this.progress.techniques.push(id);
            this.saveProgress();
            this.renderMenu();
        }

        startFight() {
            const opponent = findItem(OPPONENTS, this.selectedOpponent);
            if (!opponent || !this.progress.unlocked.includes(opponent.id)) {
                return;
            }
            this.initAudio();
            this.model.start({
                opponent: opponent.id,
                weapon: this.progress.weapon,
                armor: this.progress.armor,
                techniques: this.progress.techniques
            });
            this.menuScreen.classList.add('hidden');
            this.overlay.classList.add('hidden');
            this.overlaySecondary.classList.add('hidden');
            this.pauseButton.style.visibility = 'visible';
            this.touchControls.classList.remove('hidden');
            this.comboStatus.classList.add('hidden');
        }

        returnToMap() {
            this.showMap();
        }

        showPause() {
            this.overlayMode = 'paused';
            this.overlayTitle.textContent = 'ПАУЗА';
            this.overlayText.textContent = 'Бой остановлен. Возвращайся, когда будешь готов.';
            this.overlayButton.textContent = 'ПРОДОЛЖИТЬ';
            this.overlaySecondary.textContent = 'ВЫЙТИ НА КАРТУ';
            this.overlaySecondary.classList.remove('hidden');
            this.overlay.classList.remove('hidden');
            this.pauseButton.style.visibility = 'hidden';
        }

        showResult() {
            this.overlayMode = 'result';
            const opponent = this.model.currentOpponent;
            let reward = 0;
            let message = '';
            if (this.model.winner === 'player') {
                this.overlayTitle.textContent = 'ПОБЕДА';
                if (opponent) {
                    const firstWin = !this.progress.defeated.includes(opponent.id);
                    reward = firstWin ? opponent.reward : Math.round(opponent.reward * 0.35);
                    this.progress.coins += reward;
                    message = `Награда: +${reward} монет.`;
                    if (firstWin) {
                        this.progress.defeated.push(opponent.id);
                        const index = OPPONENTS.findIndex(item => item.id === opponent.id);
                        const next = OPPONENTS[index + 1];
                        if (next && !this.progress.unlocked.includes(next.id)) {
                            this.progress.unlocked.push(next.id);
                            message += ` Открыта арена: ${next.name}.`;
                        }
                    }
                    this.saveProgress();
                }
            } else if (this.model.winner === 'enemy') {
                this.overlayTitle.textContent = 'ПОРАЖЕНИЕ';
                message = 'Улучши снаряжение или выучи новую комбинацию.';
            } else {
                this.overlayTitle.textContent = 'НИЧЬЯ';
                message = 'Оба бойца держатся. Попробуй реванш.';
            }
            this.overlayText.textContent = message;
            this.overlayButton.textContent = 'НА КАРТУ';
            this.overlaySecondary.textContent = 'РЕВАНШ';
            this.overlaySecondary.classList.remove('hidden');
            this.overlay.classList.remove('hidden');
            this.pauseButton.style.visibility = 'hidden';
            this.touchControls.classList.add('hidden');
            this.renderMenu();
        }

        hideOverlay() {
            this.overlay.classList.add('hidden');
            this.overlaySecondary.classList.add('hidden');
            this.pauseButton.style.visibility = 'visible';
        }

        pause() {
            if (this.model.state === 'playing') {
                this.model.pause();
                this.showPause();
            } else if (this.model.state === 'paused') {
                this.model.pause();
                this.hideOverlay();
            }
        }

        initAudio() {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!this.audioContext && AudioContextClass) {
                this.audioContext = new AudioContextClass();
            }
            if (this.audioContext && this.audioContext.state === 'suspended') {
                this.audioContext.resume();
            }
        }

        playSound(event) {
            if (event.heard) {
                return;
            }
            event.heard = true;
            if (!this.audioContext || !['hit', 'block', 'swing', 'technique', 'end'].includes(event.type)) {
                return;
            }
            const now = this.audioContext.currentTime;
            const oscillator = this.audioContext.createOscillator();
            const gain = this.audioContext.createGain();
            const frequencies = { hit: 130, block: 240, swing: 320, technique: 520, end: 440 };
            oscillator.type = event.type === 'block' ? 'square' : 'sawtooth';
            oscillator.frequency.setValueAtTime(frequencies[event.type], now);
            oscillator.frequency.exponentialRampToValueAtTime(Math.max(55, frequencies[event.type] * 0.45), now + 0.12);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
            oscillator.connect(gain);
            gain.connect(this.audioContext.destination);
            oscillator.start(now);
            oscillator.stop(now + 0.15);
        }

        resize() {
            const rect = this.canvas.getBoundingClientRect();
            const width = rect.width || window.innerWidth;
            const height = rect.height || window.innerHeight;
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            this.canvas.width = Math.max(1, Math.round(width * ratio));
            this.canvas.height = Math.max(1, Math.round(height * ratio));
            this.scale = Math.min(this.canvas.width / WIDTH, this.canvas.height / HEIGHT);
            this.offsetX = (this.canvas.width - WIDTH * this.scale) / 2;
            this.offsetY = (this.canvas.height - HEIGHT * this.scale) / 2;
        }

        frame(time) {
            const dt = this.lastTime ? (time - this.lastTime) / 1000 : 0;
            this.lastTime = time;
            this.visualTime += dt;
            const previousState = this.model.state;
            this.model.update(dt);
            if (previousState === 'playing' && this.model.state === 'gameover') {
                this.showResult();
            }
            this.model.events.forEach(event => {
                if (!event.heard && event.type === 'hit') {
                    this.shake = Math.max(this.shake, 5);
                }
                if (!event.heard && event.type === 'technique') {
                    this.shake = Math.max(this.shake, 11);
                }
                this.playSound(event);
            });
            this.shake *= 0.86;
            if (this.shake < 0.1) {
                this.shake = 0;
            }
            this.updateComboStatus();
            this.render();
            requestAnimationFrame(this.frame);
        }

        updateComboStatus() {
            if (this.model.state === 'playing' && this.model.comboSequence.length > 0) {
                this.comboStatus.textContent = `КОМБО: ${this.model.comboSequence.map(entry => this.strikeLabel(entry.action)).join(' → ')}`;
                this.comboStatus.classList.remove('hidden');
            } else {
                this.comboStatus.classList.add('hidden');
            }
        }

        render() {
            const ctx = this.ctx;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = '#171419';
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            if (typeof window !== 'undefined' && window.NightRingArt) {
                window.NightRingArt.render(this, ctx);
                return;
            }
            ctx.save();
            const shakeX = this.shake ? Math.sin(this.model.elapsed * 93) * this.shake : 0;
            const shakeY = this.shake ? Math.cos(this.model.elapsed * 71) * this.shake * 0.5 : 0;
            ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
            ctx.scale(this.scale, this.scale);
            this.drawBackground(ctx);
            this.drawFighter(ctx, this.model.player, true);
            this.drawFighter(ctx, this.model.enemy, false);
            this.drawEvents(ctx);
            this.drawHUD(ctx);
            ctx.restore();
        }

        drawBackground(ctx) {
            const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
            sky.addColorStop(0, '#090b16');
            sky.addColorStop(0.62, '#1e1b4b');
            sky.addColorStop(1, '#312e81');
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);
            for (let i = 0; i < 34; i += 1) {
                const x = (i * 83 + 37) % WIDTH;
                const y = (i * 47 + 19) % 245;
                ctx.globalAlpha = 0.2 + (Math.sin(this.model.elapsed * 2 + i) + 1) * 0.18;
                ctx.fillStyle = '#e0e7ff';
                ctx.fillRect(x, y, 2, 2);
            }
            ctx.globalAlpha = 1;
            ctx.save();
            ctx.shadowColor = '#c7d2fe';
            ctx.shadowBlur = 35;
            ctx.fillStyle = '#c7d2fe';
            ctx.beginPath();
            ctx.arc(770, 112, 54, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#1e1b4b';
            ctx.beginPath();
            ctx.arc(792, 94, 54, 0, Math.PI * 2);
            ctx.fill();
            const buildings = [70, 120, 88, 155, 105, 180, 92, 140, 110, 165, 82, 130];
            buildings.forEach((height, index) => {
                const x = index * 84 - 20;
                ctx.fillStyle = index % 2 ? '#11162b' : '#151a32';
                ctx.fillRect(x, GROUND - height, 76, height);
                ctx.fillStyle = 'rgba(103, 232, 249, .16)';
                for (let row = 0; row < Math.floor(height / 28); row += 1) {
                    ctx.fillRect(x + 12, GROUND - height + 14 + row * 28, 5, 7);
                    ctx.fillRect(x + 42, GROUND - height + 14 + row * 28, 5, 7);
                }
            });
            ctx.globalAlpha = 0.12;
            ctx.fillStyle = '#a78bfa';
            for (let i = 0; i < 3; i += 1) {
                const y = 260 + i * 48 + Math.sin(this.model.elapsed + i) * 8;
                ctx.fillRect(0, y, WIDTH, 12);
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#0d1120';
            ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
            ctx.strokeStyle = 'rgba(167, 139, 250, .22)';
            ctx.lineWidth = 2;
            for (let x = -100; x < WIDTH + 100; x += 80) {
                ctx.beginPath();
                ctx.moveTo(WIDTH / 2, GROUND);
                ctx.lineTo(x, HEIGHT);
                ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(103, 232, 249, .35)';
            ctx.beginPath();
            ctx.moveTo(0, GROUND);
            ctx.lineTo(WIDTH, GROUND);
            ctx.stroke();
        }

        drawFighter(ctx, fighter, player) {
            const color = fighter.color || (player ? '#67e8f9' : '#a78bfa');
            const dark = player ? '#155e75' : '#4c1d95';
            const attack = fighter.currentAttack;
            const attackProgress = attack ? clamp(fighter.actionTime / (attack.startup + attack.active), 0, 1) : 0;
            const strike = attack ? Math.sin(attackProgress * Math.PI) : 0;
            const bob = fighter.grounded && !fighter.action ? Math.sin(this.model.elapsed * 3 + fighter.x) * 2 : 0;
            const walk = fighter.grounded && !fighter.action ? Math.sin(this.model.elapsed * 8 + fighter.x) * 5 : 0;
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.ellipse(fighter.x, GROUND + 5, 42 + strike * 8, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = fighter.flash > 0 ? 0.55 : 1;
            ctx.translate(fighter.x, fighter.y + bob);
            ctx.scale(fighter.facing, 1);
            if (fighter.technique) {
                ctx.globalAlpha = 0.25 + strike * 0.25;
                ctx.strokeStyle = fighter.technique.color;
                ctx.lineWidth = 4;
                ctx.shadowColor = fighter.technique.color;
                ctx.shadowBlur = 22;
                ctx.beginPath();
                ctx.arc(0, -65, 52 + strike * 24, 0, Math.PI * 2);
                ctx.stroke();
                ctx.shadowBlur = 0;
                ctx.globalAlpha = fighter.flash > 0 ? 0.55 : 1;
            }
            ctx.fillStyle = dark;
            ctx.beginPath();
            ctx.moveTo(-17, -94);
            ctx.quadraticCurveTo(-48 - walk, -72, -52 + Math.sin(this.model.elapsed * 5) * 5, -38);
            ctx.lineTo(-10, -49);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#252a45';
            ctx.lineWidth = 13;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-10, -43);
            ctx.lineTo(-18 + walk - strike * 8, -5);
            ctx.moveTo(10, -43);
            ctx.lineTo(18 - walk + strike * 12, -5);
            ctx.stroke();
            ctx.fillStyle = '#20263e';
            ctx.beginPath();
            ctx.moveTo(-23, -91);
            ctx.lineTo(20, -91);
            ctx.lineTo(27, -43);
            ctx.lineTo(-25, -43);
            ctx.closePath();
            ctx.fill();
            if (fighter.armor.id !== 'cloth') {
                ctx.fillStyle = fighter.armor.color;
                ctx.globalAlpha = 0.75;
                ctx.fillRect(-29, -91, 13, 17);
                ctx.fillRect(17, -91, 13, 17);
                ctx.globalAlpha = fighter.flash > 0 ? 0.55 : 1;
            }
            ctx.fillStyle = color;
            ctx.fillRect(-19, -79, 38, 6);
            ctx.fillRect(-4, -91, 8, 48);
            ctx.fillStyle = '#111827';
            ctx.beginPath();
            ctx.arc(0, -113, 21, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(0, -113, 21, Math.PI * 1.05, Math.PI * 1.95);
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = color;
            ctx.fillRect(7, -118, 12, 4);
            ctx.strokeStyle = color;
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(15, -82);
            ctx.lineTo(31 + strike * 38, fighter.action === 'kick' ? -48 : -68 - strike * 8);
            ctx.stroke();
            if (fighter.action === 'kick') {
                ctx.strokeStyle = '#252a45';
                ctx.lineWidth = 13;
                ctx.beginPath();
                ctx.moveTo(8, -43);
                ctx.lineTo(28 + strike * 38, -20);
                ctx.stroke();
            }
            this.drawWeapon(ctx, fighter, color, strike);
            if (fighter.blocking) {
                ctx.strokeStyle = color;
                ctx.lineWidth = 5;
                ctx.globalAlpha = 0.8;
                ctx.shadowColor = color;
                ctx.shadowBlur = 18;
                ctx.beginPath();
                ctx.arc(19, -66, 43, -Math.PI / 2, Math.PI / 2);
                ctx.stroke();
                ctx.shadowBlur = 0;
            }
            if (attack && fighter.actionTime >= attack.startup && fighter.actionTime <= attack.startup + attack.active) {
                for (let i = 0; i < 3; i += 1) {
                    ctx.globalAlpha = 0.18 + i * 0.1;
                    ctx.strokeStyle = attack.color || color;
                    ctx.lineWidth = 5 + i * 2;
                    ctx.beginPath();
                    ctx.arc(12 - i * 8, -66, 65 + i * 10 + strike * 18, -1.1, 1.1);
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        drawWeapon(ctx, fighter, color, strike) {
            const weapon = fighter.weapon || WEAPONS[0];
            ctx.save();
            ctx.translate(31 + strike * 38, -70 - strike * 8);
            ctx.rotate(-0.35 + strike * 0.8);
            ctx.shadowColor = color;
            ctx.shadowBlur = weapon.id === 'street' ? 4 : 16;
            if (weapon.id === 'street') {
                ctx.strokeStyle = '#a16207';
                ctx.lineWidth = 6;
                ctx.beginPath();
                ctx.moveTo(-18, 22);
                ctx.lineTo(18, -28);
                ctx.stroke();
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(-18, 22);
                ctx.lineTo(18, -28);
                ctx.stroke();
            } else {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(-4, 12);
                ctx.lineTo(5, -38);
                ctx.lineTo(12, -48);
                ctx.lineTo(10, 10);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#e2e8f0';
                ctx.fillRect(-10, 8, 25, 5);
            }
            ctx.restore();
        }

        drawEvents(ctx) {
            this.model.events.forEach(event => {
                if (event.life === undefined) {
                    return;
                }
                const alpha = clamp(event.life * 2.5, 0, 1);
                ctx.globalAlpha = alpha;
                ctx.strokeStyle = event.color;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(event.x, event.y, 10 + (1 - alpha) * 34, 0, Math.PI * 2);
                ctx.stroke();
                for (let i = 0; i < 6; i += 1) {
                    const angle = i * Math.PI / 3 + event.x * 0.01;
                    const inner = 12 + (1 - alpha) * 18;
                    const outer = inner + 14 * alpha;
                    ctx.beginPath();
                    ctx.moveTo(event.x + Math.cos(angle) * inner, event.y + Math.sin(angle) * inner);
                    ctx.lineTo(event.x + Math.cos(angle) * outer, event.y + Math.sin(angle) * outer);
                    ctx.stroke();
                }
                if (event.name || event.damage) {
                    ctx.textAlign = 'center';
                    ctx.font = 'bold 15px Arial';
                    ctx.fillStyle = event.color;
                    ctx.fillText(event.name || `-${event.damage}`, event.x, event.y - 28 - (1 - alpha) * 20);
                    ctx.textAlign = 'left';
                }
            });
            ctx.globalAlpha = 1;
        }

        drawBar(ctx, x, y, width, height, value, color, maxValue = 100) {
            ctx.fillStyle = 'rgba(15, 23, 42, .9)';
            ctx.fillRect(x, y, width, height);
            ctx.fillStyle = color;
            ctx.fillRect(x + 2, y + 2, (width - 4) * clamp(value / maxValue, 0, 1), height - 4);
            ctx.strokeStyle = 'rgba(226, 232, 240, .35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, width, height);
        }

        drawHUD(ctx) {
            ctx.textAlign = 'left';
            ctx.font = 'bold 15px Arial';
            ctx.fillStyle = '#67e8f9';
            ctx.fillText('ТЫ', 45, 23);
            ctx.fillStyle = '#a78bfa';
            ctx.textAlign = 'right';
            ctx.fillText(this.model.enemy.label.toUpperCase(), WIDTH - 45, 23);
            ctx.textAlign = 'left';
            this.drawBar(ctx, 45, 32, 340, 18, this.model.player.health, '#67e8f9', this.model.player.maxHealth);
            this.drawBar(ctx, WIDTH - 385, 32, 340, 18, this.model.enemy.health, '#a78bfa', this.model.enemy.maxHealth);
            this.drawBar(ctx, 45, 56, 340, 6, this.model.player.energy, '#22d3ee');
            this.drawBar(ctx, WIDTH - 385, 56, 340, 6, this.model.enemy.energy, '#8b5cf6');
            ctx.textAlign = 'center';
            ctx.font = 'bold 27px Arial';
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(String(Math.ceil(this.model.timeLeft)).padStart(2, '0'), WIDTH / 2, 91);
            ctx.font = '11px Arial';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText('ДО КОНЦА БОЯ', WIDTH / 2, 108);
            ctx.textAlign = 'left';
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { FightModel, Fighter, ATTACKS, WEAPONS, ARMORS, TECHNIQUES, OPPONENTS, defaultProgress, WIDTH, HEIGHT, GROUND };
    }

    if (typeof window !== 'undefined') {
        window.addEventListener('DOMContentLoaded', () => new ArenaApp());
    }
})();
