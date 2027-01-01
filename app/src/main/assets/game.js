(() => {
    'use strict';

    const WIDTH = 960;
    const HEIGHT = 540;
    const GROUND = 438;
    const ATTACKS = {
        punch: { startup: 0.08, active: 0.09, recovery: 0.16, damage: 7, range: 78, energy: 7, knockback: 18 },
        kick: { startup: 0.16, active: 0.11, recovery: 0.24, damage: 12, range: 102, energy: 12, knockback: 28 },
        special: { startup: 0.24, active: 0.16, recovery: 0.34, damage: 22, range: 126, energy: 30, knockback: 46 }
    };

    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const duration = attack => attack.startup + attack.active + attack.recovery;

    class Fighter {
        constructor(x, facing, label) {
            this.x = x;
            this.y = GROUND;
            this.vy = 0;
            this.facing = facing;
            this.label = label;
            this.health = 100;
            this.energy = 100;
            this.action = null;
            this.actionTime = 0;
            this.hitDone = false;
            this.hitstun = 0;
            this.blocking = false;
            this.grounded = true;
            this.flash = 0;
        }
    }

    class FightModel {
        constructor() {
            this.reset();
        }

        reset() {
            this.player = new Fighter(280, 1, 'ТЫ');
            this.enemy = new Fighter(680, -1, 'ТЕНЬ');
            this.input = { left: false, right: false, block: false };
            this.aiInput = { left: false, right: false, block: false };
            this.state = 'menu';
            this.timeLeft = 60;
            this.elapsed = 0;
            this.aiClock = 0;
            this.winner = null;
            this.events = [];
        }

        start() {
            this.reset();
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
            if (pressed && (action === 'jump' || Object.prototype.hasOwnProperty.call(ATTACKS, action))) {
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
            if (Object.prototype.hasOwnProperty.call(ATTACKS, action)) {
                return this.tryAttack(this.player, this.enemy, action);
            }
            return false;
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
            attacker.actionTime = 0;
            attacker.hitDone = false;
            attacker.facing = defender.x >= attacker.x ? 1 : -1;
            this.emit('swing', attacker.x, attacker.y - 70, attacker === this.player ? '#67e8f9' : '#a78bfa', 0.2);
            return true;
        }

        update(dt) {
            if (this.state !== 'playing') {
                return;
            }
            dt = clamp(dt, 0, 0.04);
            this.elapsed += dt;
            this.timeLeft = Math.max(0, this.timeLeft - dt);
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
                this.advanceAttack(fighter, opponent, dt);
                return;
            }
            if (fighter.hitstun > 0) {
                fighter.blocking = false;
                return;
            }
            fighter.facing = opponent.x >= fighter.x ? 1 : -1;
            fighter.blocking = input.block === true && fighter.energy > 0;
            if (!fighter.blocking) {
                const direction = (input.right ? 1 : 0) - (input.left ? 1 : 0);
                fighter.x = clamp(fighter.x + direction * 220 * dt, 42, WIDTH - 42);
            }
        }

        advanceAttack(fighter, opponent, dt) {
            const attack = ATTACKS[fighter.action];
            fighter.actionTime += dt;
            const activeStart = attack.startup;
            const activeEnd = attack.startup + attack.active;
            if (!fighter.hitDone && fighter.actionTime >= activeStart && fighter.actionTime <= activeEnd && this.inRange(fighter, opponent, attack)) {
                fighter.hitDone = true;
                this.applyHit(fighter, opponent, attack);
            }
            if (fighter.actionTime >= duration(attack)) {
                fighter.action = null;
                fighter.actionTime = 0;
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
            if (blocked) {
                const chipDamage = Math.max(1, attack.damage * 0.18);
                defender.health = Math.max(0, defender.health - chipDamage);
                defender.energy = Math.max(0, defender.energy - attack.damage * 1.4);
                defender.hitstun = 0.12;
                defender.x = clamp(defender.x + attacker.facing * attack.knockback * 0.25, 42, WIDTH - 42);
                this.emit('block', hitX, hitY, '#a78bfa', 0.35);
                if (defender.energy <= 0) {
                    defender.hitstun = 0.55;
                    defender.blocking = false;
                    this.emit('break', hitX, hitY, '#fbbf24', 0.5);
                }
            } else {
                defender.health = Math.max(0, defender.health - attack.damage);
                defender.hitstun = attack === ATTACKS.special ? 0.46 : 0.24;
                defender.action = null;
                defender.actionTime = 0;
                defender.blocking = false;
                defender.flash = 0.16;
                defender.x = clamp(defender.x + attacker.facing * attack.knockback, 42, WIDTH - 42);
                this.emit('hit', hitX, hitY, attacker === this.player ? '#67e8f9' : '#f0abfc', 0.4);
            }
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
                }
            }
            fighter.x = clamp(fighter.x, 42, WIDTH - 42);
        }

        updateAI(dt) {
            const enemy = this.enemy;
            const player = this.player;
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
            this.aiClock = 0.12 + Math.random() * 0.18;
            this.aiInput.left = false;
            this.aiInput.right = false;
            this.aiInput.block = false;
            const distance = Math.abs(player.x - enemy.x);
            if (player.action && distance < 155 && Math.random() < 0.62) {
                this.aiInput.block = true;
                return;
            }
            if (distance > 145) {
                if (player.x > enemy.x) {
                    this.aiInput.right = true;
                } else {
                    this.aiInput.left = true;
                }
                if (distance > 230 && Math.random() < 0.08) {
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
            if (distance < 122 && Math.random() < 0.72) {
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
            if (playerDown && enemyDown) {
                this.winner = 'draw';
            } else if (enemyDown) {
                this.winner = 'player';
            } else if (playerDown) {
                this.winner = 'enemy';
            } else if (this.player.health === this.enemy.health) {
                this.winner = 'draw';
            } else {
                this.winner = this.player.health > this.enemy.health ? 'player' : 'enemy';
            }
            this.state = 'gameover';
            this.emit('end', WIDTH / 2, 190, this.winner === 'player' ? '#67e8f9' : '#a78bfa', 1);
        }

        emit(type, x, y, color, life) {
            this.events.push({ type, x, y, color, life, heard: false });
        }
    }

    class ArenaApp {
        constructor() {
            this.canvas = document.getElementById('game');
            this.ctx = this.canvas.getContext('2d');
            this.overlay = document.getElementById('overlay');
            this.overlayTitle = document.getElementById('overlay-title');
            this.overlayText = document.getElementById('overlay-text');
            this.overlayButton = document.getElementById('overlay-button');
            this.pauseButton = document.getElementById('pause-button');
            this.model = new FightModel();
            this.overlayMode = 'menu';
            this.lastTime = 0;
            this.audioContext = null;
            this.bindEvents();
            this.resize();
            this.showMenu();
            window.nightRingPause = () => this.pause();
            this.frame = this.frame.bind(this);
            requestAnimationFrame(this.frame);
        }

        bindEvents() {
            this.overlayButton.addEventListener('click', () => {
                this.initAudio();
                if (this.overlayMode === 'paused') {
                    this.model.pause();
                    this.hideOverlay();
                } else {
                    this.model.start();
                    this.hideOverlay();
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

        showMenu() {
            this.overlayMode = 'menu';
            this.overlayTitle.innerHTML = 'НОЧНОЙ<br><span>РИНГ</span>';
            this.overlayText.innerHTML = 'Сразись с тенью в офлайн-арене.<br>Управляй дистанцией, блоком и энергией.';
            this.overlayButton.textContent = 'НАЧАТЬ БОЙ';
            this.overlay.classList.remove('hidden');
            this.pauseButton.style.visibility = 'hidden';
        }

        showPause() {
            this.overlayMode = 'paused';
            this.overlayTitle.textContent = 'ПАУЗА';
            this.overlayText.textContent = 'Бой остановлен. Возвращайся, когда будешь готов.';
            this.overlayButton.textContent = 'ПРОДОЛЖИТЬ';
            this.overlay.classList.remove('hidden');
            this.pauseButton.style.visibility = 'hidden';
        }

        showResult() {
            this.overlayMode = 'gameover';
            if (this.model.winner === 'player') {
                this.overlayTitle.textContent = 'ПОБЕДА';
                this.overlayText.textContent = 'Тень отступила. Арена снова твоя.';
            } else if (this.model.winner === 'enemy') {
                this.overlayTitle.textContent = 'ПОРАЖЕНИЕ';
                this.overlayText.textContent = 'Тень сильнее в этот раз. Попробуй другой стиль.';
            } else {
                this.overlayTitle.textContent = 'НИЧЬЯ';
                this.overlayText.textContent = 'Оба бойца держатся. Реванш?';
            }
            this.overlayButton.textContent = 'ЕЩЁ РАЗ';
            this.overlay.classList.remove('hidden');
            this.pauseButton.style.visibility = 'hidden';
        }

        hideOverlay() {
            this.overlay.classList.add('hidden');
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
            if (!this.audioContext || !['hit', 'block', 'swing', 'end'].includes(event.type)) {
                return;
            }
            const now = this.audioContext.currentTime;
            const oscillator = this.audioContext.createOscillator();
            const gain = this.audioContext.createGain();
            const frequencies = { hit: 130, block: 240, swing: 320, end: 440 };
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
            const previousState = this.model.state;
            this.model.update(dt);
            if (previousState === 'playing' && this.model.state === 'gameover') {
                this.showResult();
            }
            this.model.events.forEach(event => this.playSound(event));
            this.render();
            requestAnimationFrame(this.frame);
        }

        render() {
            const ctx = this.ctx;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = '#090b16';
            ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            ctx.save();
            ctx.translate(this.offsetX, this.offsetY);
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
            for (let i = 0; i < 30; i += 1) {
                const x = (i * 83 + 37) % WIDTH;
                const y = (i * 47 + 19) % 245;
                ctx.globalAlpha = 0.25 + (i % 4) * 0.12;
                ctx.fillStyle = '#e0e7ff';
                ctx.fillRect(x, y, 2, 2);
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#c7d2fe';
            ctx.beginPath();
            ctx.arc(770, 112, 54, 0, Math.PI * 2);
            ctx.fill();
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
            const color = player ? '#67e8f9' : '#a78bfa';
            const dark = player ? '#155e75' : '#4c1d95';
            const walk = fighter.grounded && !fighter.action ? Math.sin(this.model.elapsed * 8 + fighter.x) * 5 : 0;
            ctx.save();
            ctx.globalAlpha = 0.28;
            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.ellipse(fighter.x, GROUND + 5, 42, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = fighter.flash > 0 ? 0.55 : 1;
            ctx.translate(fighter.x, fighter.y);
            ctx.scale(fighter.facing, 1);
            ctx.fillStyle = dark;
            ctx.beginPath();
            ctx.moveTo(-17, -94);
            ctx.lineTo(-52, -38);
            ctx.lineTo(-10, -49);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#252a45';
            ctx.lineWidth = 13;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-10, -43);
            ctx.lineTo(-18 + walk, -5);
            ctx.moveTo(10, -43);
            ctx.lineTo(18 - walk, -5);
            ctx.stroke();
            ctx.fillStyle = '#20263e';
            ctx.beginPath();
            ctx.moveTo(-23, -91);
            ctx.lineTo(20, -91);
            ctx.lineTo(27, -43);
            ctx.lineTo(-25, -43);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = color;
            ctx.fillRect(-19, -79, 38, 6);
            ctx.fillRect(-4, -91, 8, 48);
            ctx.fillStyle = '#111827';
            ctx.beginPath();
            ctx.arc(0, -113, 21, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(0, -113, 21, Math.PI * 1.05, Math.PI * 1.95);
            ctx.stroke();
            ctx.fillStyle = color;
            ctx.fillRect(7, -118, 12, 4);
            let extension = 0;
            if (fighter.action) {
                const attack = ATTACKS[fighter.action];
                const progress = clamp(fighter.actionTime / (attack.startup + attack.active), 0, 1);
                extension = Math.sin(progress * Math.PI) * 38;
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(15, -82);
            ctx.lineTo(31 + extension, fighter.action === 'kick' ? -48 : -68);
            ctx.stroke();
            if (fighter.action === 'kick') {
                ctx.strokeStyle = '#252a45';
                ctx.lineWidth = 13;
                ctx.beginPath();
                ctx.moveTo(8, -43);
                ctx.lineTo(28 + extension, -20);
                ctx.stroke();
            }
            if (fighter.blocking) {
                ctx.strokeStyle = color;
                ctx.lineWidth = 5;
                ctx.globalAlpha = 0.8;
                ctx.beginPath();
                ctx.arc(19, -66, 43, -Math.PI / 2, Math.PI / 2);
                ctx.stroke();
            }
            if (fighter.action) {
                const attack = ATTACKS[fighter.action];
                if (fighter.actionTime >= attack.startup && fighter.actionTime <= attack.startup + attack.active) {
                    ctx.globalAlpha = 0.35;
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 8;
                    ctx.beginPath();
                    ctx.arc(12, -66, 72, -1.1, 1.1);
                    ctx.stroke();
                }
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
            });
            ctx.globalAlpha = 1;
        }

        drawBar(ctx, x, y, width, height, value, color) {
            ctx.fillStyle = 'rgba(15, 23, 42, .9)';
            ctx.fillRect(x, y, width, height);
            ctx.fillStyle = color;
            ctx.fillRect(x + 2, y + 2, (width - 4) * clamp(value / 100, 0, 1), height - 4);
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
            ctx.fillText('ТЕНЬ', WIDTH - 45, 23);
            ctx.textAlign = 'left';
            this.drawBar(ctx, 45, 32, 340, 18, this.model.player.health, '#67e8f9');
            this.drawBar(ctx, WIDTH - 385, 32, 340, 18, this.model.enemy.health, '#a78bfa');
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
        module.exports = { FightModel, Fighter, ATTACKS, WIDTH, HEIGHT, GROUND };
    }

    if (typeof window !== 'undefined') {
        window.addEventListener('DOMContentLoaded', () => new ArenaApp());
    }
})();
