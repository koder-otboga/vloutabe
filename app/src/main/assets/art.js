(() => {
    'use strict';

    const WIDTH = 960;
    const HEIGHT = 540;
    const GROUND = 438;
    const JOINTS = ['hip', 'chest', 'head', 'frontElbow', 'frontHand', 'backElbow', 'backHand', 'frontKnee', 'frontFoot', 'backKnee', 'backFoot'];
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeInOut = t => t * t * (3 - 2 * t);
    const easeOut = t => 1 - Math.pow(1 - t, 3);
    const duration = attack => attack.startup + attack.active + attack.recovery;

    const pose = overrides => Object.assign({
        hip: [0, -58], chest: [0, -96], head: [2, -124],
        frontElbow: [18, -86], frontHand: [30, -72],
        backElbow: [-18, -86], backHand: [-26, -72],
        frontKnee: [15, -30], frontFoot: [24, 0],
        backKnee: [-15, -30], backFoot: [-24, 0],
        lean: 0, weaponAngle: -0.65, cape: 0, headTilt: 0
    }, overrides || {});

    const POSES = {
        idle: pose(),
        walk: pose({ hip: [0, -56], chest: [-3, -94], head: [-1, -122], frontElbow: [24, -84], frontHand: [34, -68], backElbow: [-24, -86], backHand: [-34, -74], frontKnee: [24, -28], frontFoot: [36, 0], backKnee: [-22, -28], backFoot: [-32, 0], cape: 0.35 }),
        block: pose({ hip: [-4, -52], chest: [-8, -90], head: [-4, -116], frontElbow: [22, -92], frontHand: [42, -82], backElbow: [8, -82], backHand: [32, -72], frontKnee: [22, -28], backKnee: [-20, -28], lean: -0.08, weaponAngle: 1.1 }),
        hit: pose({ hip: [-12, -54], chest: [-20, -88], head: [-26, -112], frontElbow: [2, -72], frontHand: [5, -58], backElbow: [-30, -94], backHand: [-38, -92], frontKnee: [12, -28], frontFoot: [12, 0], backKnee: [-24, -28], backFoot: [-32, 0], lean: -0.25, weaponAngle: -1.4, headTilt: -0.25 }),
        jump: pose({ hip: [0, -62], chest: [0, -100], head: [0, -128], frontElbow: [24, -94], frontHand: [34, -82], backElbow: [-24, -92], backHand: [-34, -80], frontKnee: [26, -42], frontFoot: [12, -12], backKnee: [-22, -40], backFoot: [-30, -10], weaponAngle: -1.1, cape: 0.8 }),
        punchWind: pose({ chest: [-10, -94], head: [-8, -120], frontElbow: [-4, -88], frontHand: [-24, -78], backElbow: [12, -84], backHand: [26, -74], frontFoot: [18, 0], backFoot: [-28, 0], lean: -0.16, weaponAngle: -1.5 }),
        punchHit: pose({ hip: [8, -56], chest: [14, -94], head: [18, -120], frontElbow: [42, -88], frontHand: [76, -80], backElbow: [-10, -84], backHand: [-22, -72], frontKnee: [28, -28], frontFoot: [40, 0], backFoot: [-26, 0], lean: 0.22, weaponAngle: 0.15 }),
        punchFollow: pose({ hip: [4, -56], chest: [4, -92], head: [8, -118], frontElbow: [30, -74], frontHand: [48, -58], backElbow: [-12, -82], backHand: [-24, -70], frontFoot: [34, 0], backFoot: [-26, 0], lean: 0.1, weaponAngle: 0.8 }),
        kickWind: pose({ hip: [-8, -58], chest: [-12, -94], head: [-10, -120], frontKnee: [28, -48], frontFoot: [10, -20], backKnee: [-16, -30], backFoot: [-24, 0], frontHand: [12, -80], backHand: [-28, -76], lean: -0.12, weaponAngle: -1.1 }),
        kickHit: pose({ hip: [4, -62], chest: [10, -96], head: [14, -122], frontKnee: [48, -52], frontFoot: [86, -38], backKnee: [-14, -30], backFoot: [-24, 0], frontHand: [4, -82], backHand: [-30, -70], lean: 0.18, weaponAngle: 0.4 }),
        specialWind: pose({ hip: [-8, -54], chest: [-18, -96], head: [-20, -124], frontElbow: [-28, -116], frontHand: [-38, -144], backElbow: [8, -90], backHand: [24, -76], frontKnee: [20, -28], backFoot: [-30, 0], lean: -0.2, weaponAngle: -2.2, cape: 0.5 }),
        specialHit: pose({ hip: [10, -56], chest: [22, -92], head: [28, -118], frontElbow: [46, -102], frontHand: [82, -72], backElbow: [4, -80], backHand: [-20, -68], frontFoot: [44, 0], backFoot: [-30, 0], lean: 0.28, weaponAngle: 0.65, cape: 1 }),
        specialFollow: pose({ hip: [6, -56], chest: [8, -90], head: [12, -116], frontElbow: [34, -68], frontHand: [58, -42], backElbow: [-8, -78], backHand: [-22, -68], frontFoot: [38, 0], backFoot: [-28, 0], lean: 0.12, weaponAngle: 1.4, cape: 0.7 })
    };

    function blendPose(a, b, t) {
        const result = {
            lean: lerp(a.lean || 0, b.lean || 0, t),
            weaponAngle: lerp(a.weaponAngle || 0, b.weaponAngle || 0, t),
            cape: lerp(a.cape || 0, b.cape || 0, t),
            headTilt: lerp(a.headTilt || 0, b.headTilt || 0, t)
        };
        JOINTS.forEach(key => {
            const from = a[key] || [0, 0];
            const to = b[key] || [0, 0];
            result[key] = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
        });
        return result;
    }

    function sampleKeys(keys, progress) {
        if (progress <= keys[0].at) {
            return keys[0].pose;
        }
        for (let i = 1; i < keys.length; i += 1) {
            const next = keys[i];
            if (progress <= next.at) {
                const previous = keys[i - 1];
                const span = next.at - previous.at || 1;
                const local = clamp((progress - previous.at) / span, 0, 1);
                const eased = next.ease === 'out' ? easeOut(local) : easeInOut(local);
                return blendPose(previous.pose, next.pose, eased);
            }
        }
        return keys[keys.length - 1].pose;
    }

    function attackKeys(fighter) {
        const attack = fighter.currentAttack;
        const total = duration(attack);
        const startup = clamp(attack.startup / total, 0.06, 0.72);
        const activeEnd = clamp((attack.startup + attack.active) / total, startup + 0.04, 0.94);
        const kind = fighter.technique ? fighter.technique.id : fighter.action;
        if (kind === 'punch' || kind === 'double_punch') {
            return [
                { at: 0, pose: POSES.idle },
                { at: startup * 0.55, pose: POSES.punchWind },
                { at: startup, pose: POSES.punchHit, ease: 'out' },
                { at: activeEnd, pose: POSES.punchFollow },
                { at: 1, pose: POSES.idle }
            ];
        }
        if (kind === 'kick' || kind === 'moon_kick') {
            return [
                { at: 0, pose: POSES.idle },
                { at: startup * 0.6, pose: POSES.kickWind },
                { at: startup, pose: POSES.kickHit, ease: 'out' },
                { at: activeEnd, pose: POSES.punchFollow },
                { at: 1, pose: POSES.idle }
            ];
        }
        return [
            { at: 0, pose: POSES.idle },
            { at: startup * 0.65, pose: POSES.specialWind },
            { at: startup, pose: POSES.specialHit, ease: 'out' },
            { at: activeEnd, pose: POSES.specialFollow },
            { at: 1, pose: POSES.idle }
        ];
    }

    function getPose(fighter, time) {
        let current;
        if (!fighter.grounded) {
            current = blendPose(POSES.idle, POSES.jump, 0.88);
        } else if (fighter.hitstun > 0) {
            current = blendPose(POSES.idle, POSES.hit, clamp(fighter.hitstun * 5, 0, 1));
        } else if (fighter.blocking) {
            current = blendPose(POSES.idle, POSES.block, 0.92);
        } else if (fighter.currentAttack) {
            current = sampleKeys(attackKeys(fighter), clamp(fighter.actionTime / duration(fighter.currentAttack), 0, 1));
        } else if (fighter.moveDirection) {
            const wave = (Math.sin(time * 10 + fighter.x * 0.02) + 1) / 2;
            current = blendPose(POSES.idle, POSES.walk, 0.35 + wave * 0.5);
        } else {
            const breath = (Math.sin(time * 2.8 + fighter.x * 0.01) + 1) / 2;
            current = blendPose(POSES.idle, POSES.walk, breath * 0.08);
            current.chest[1] += Math.sin(time * 2.8) * 1.2;
            current.head[1] += Math.sin(time * 2.8) * 1.2;
        }
        return current;
    }

    function circle(ctx, x, y, radius, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    function limb(ctx, start, middle, end, color, width) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#17151a';
        ctx.lineWidth = width + 5;
        ctx.beginPath();
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(middle[0], middle[1]);
        ctx.lineTo(end[0], end[1]);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(start[0], start[1]);
        ctx.lineTo(middle[0], middle[1]);
        ctx.lineTo(end[0], end[1]);
        ctx.stroke();
        circle(ctx, middle[0], middle[1], width * 0.42, color);
    }

    function drawPagoda(ctx, x, y, scale, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.fillStyle = color;
        ctx.fillRect(-24, -76, 48, 76);
        for (let i = 0; i < 3; i += 1) {
            const width = 76 - i * 14;
            const roofY = -78 - i * 28;
            ctx.beginPath();
            ctx.moveTo(-width / 2, roofY);
            ctx.quadraticCurveTo(0, roofY - 18, width / 2, roofY);
            ctx.lineTo(width / 2 - 8, roofY + 7);
            ctx.lineTo(-width / 2 + 8, roofY + 7);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(-18, roofY + 7, 36, 20);
        }
        ctx.fillRect(-3, -174, 6, 20);
        ctx.restore();
    }

    function drawTorii(ctx, x, y, scale, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.strokeStyle = color;
        ctx.lineCap = 'round';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(-62, 0);
        ctx.lineTo(-62, -112);
        ctx.moveTo(62, 0);
        ctx.lineTo(62, -112);
        ctx.stroke();
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-82, -112);
        ctx.quadraticCurveTo(0, -126, 82, -112);
        ctx.moveTo(-72, -91);
        ctx.lineTo(72, -91);
        ctx.stroke();
        ctx.restore();
    }

    function drawBamboo(ctx, x, y, scale, time) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.strokeStyle = '#35513f';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-8, -90, 8 + Math.sin(time) * 4, -190);
        ctx.stroke();
        ctx.strokeStyle = '#68805a';
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i += 1) {
            const leafY = -55 - i * 27;
            const direction = i % 2 ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(0, leafY);
            ctx.quadraticCurveTo(direction * 30, leafY - 18, direction * 48, leafY - 8);
            ctx.quadraticCurveTo(direction * 26, leafY + 2, 0, leafY);
            ctx.fillStyle = '#42634a';
            ctx.fill();
        }
        ctx.restore();
    }

    function drawBackground(app, ctx) {
        const time = app.visualTime || 0;
        const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        sky.addColorStop(0, '#111a2c');
        sky.addColorStop(0.55, '#3b3040');
        sky.addColorStop(1, '#9a5b46');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        ctx.save();
        ctx.shadowColor = '#e8b66b';
        ctx.shadowBlur = 45;
        circle(ctx, 760, 118, 68, '#d96b4f');
        ctx.restore();
        ctx.fillStyle = 'rgba(232, 220, 194, .09)';
        for (let i = 0; i < 4; i += 1) {
            ctx.beginPath();
            ctx.ellipse(160 + i * 220 + Math.sin(time * 0.2 + i) * 20, 118 + i % 2 * 48, 130, 18, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = '#26374a';
        ctx.beginPath();
        ctx.moveTo(0, 330);
        ctx.lineTo(120, 210);
        ctx.lineTo(230, 302);
        ctx.lineTo(370, 176);
        ctx.lineTo(520, 310);
        ctx.lineTo(690, 196);
        ctx.lineTo(830, 300);
        ctx.lineTo(960, 220);
        ctx.lineTo(960, 438);
        ctx.lineTo(0, 438);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1b2b3b';
        ctx.beginPath();
        ctx.moveTo(0, 360);
        ctx.lineTo(180, 270);
        ctx.lineTo(330, 350);
        ctx.lineTo(510, 250);
        ctx.lineTo(710, 350);
        ctx.lineTo(870, 260);
        ctx.lineTo(960, 320);
        ctx.lineTo(960, 438);
        ctx.lineTo(0, 438);
        ctx.closePath();
        ctx.fill();
        drawPagoda(ctx, 112, 354, 0.72, '#151e2c');
        drawPagoda(ctx, 872, 350, 0.58, '#151e2c');
        drawTorii(ctx, 480, 370, 1.05, '#8f3d35');
        drawBamboo(ctx, 42, 438, 1.1, time * 0.7);
        drawBamboo(ctx, 918, 438, 0.9, time * 0.6 + 2);
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = '#e8dcc2';
        for (let i = 0; i < 3; i += 1) {
            ctx.fillRect(0, 270 + i * 48 + Math.sin(time * 0.7 + i) * 8, WIDTH, 10);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#292526';
        ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
        ctx.strokeStyle = 'rgba(214, 179, 106, .22)';
        ctx.lineWidth = 2;
        for (let y = GROUND + 18; y < HEIGHT; y += 22) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(WIDTH, y);
            ctx.stroke();
        }
        for (let x = -100; x < WIDTH + 100; x += 90) {
            ctx.beginPath();
            ctx.moveTo(WIDTH / 2, GROUND);
            ctx.lineTo(x, HEIGHT);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(214, 179, 106, .32)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(480, 366, 212, 0.15, Math.PI * 1.82);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(232, 220, 194, .45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        ctx.lineTo(WIDTH, GROUND);
        ctx.stroke();
    }

    function drawPetals(app, ctx, foreground) {
        const time = app.visualTime || 0;
        const count = foreground ? 8 : 18;
        ctx.save();
        for (let i = 0; i < count; i += 1) {
            const speed = 12 + i % 4 * 5;
            const x = (i * 137 + time * speed) % (WIDTH + 100) - 50;
            const y = (i * 73 + time * (18 + i % 3 * 4)) % (GROUND + 30);
            const alpha = foreground ? 0.55 : 0.25 + i % 3 * 0.12;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = i % 3 ? '#e7a1a5' : '#f2c1bd';
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(time * (0.8 + i % 3 * 0.2) + i);
            ctx.beginPath();
            ctx.ellipse(0, 0, 5, 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.restore();
    }

    function drawCape(ctx, fighter, current, accent, time) {
        const hip = current.hip;
        const wave = Math.sin(time * 5 + fighter.x) * 5 + current.cape * 12;
        ctx.fillStyle = fighter.color || '#8f3d35';
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(hip[0] - 15, hip[1] - 34);
        ctx.quadraticCurveTo(-48 - wave, hip[1] - 12, -56 - wave, hip[1] + 34);
        ctx.lineTo(hip[0] - 4, hip[1] + 18);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    function drawHakama(ctx, current, color) {
        const hip = current.hip;
        const front = current.frontKnee;
        const back = current.backKnee;
        ctx.fillStyle = color;
        ctx.strokeStyle = '#17151a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(hip[0] - 20, hip[1] - 4);
        ctx.lineTo(hip[0] + 20, hip[1] - 4);
        ctx.lineTo(front[0] + 15, front[1] + 8);
        ctx.lineTo(2, hip[1] + 16);
        ctx.lineTo(back[0] - 15, back[1] + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(232, 220, 194, .28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hip[0], hip[1]);
        ctx.lineTo(2, hip[1] + 16);
        ctx.stroke();
    }

    function drawBody(ctx, fighter, current, cloth, accent) {
        const hip = current.hip;
        const chest = current.chest;
        ctx.fillStyle = cloth;
        ctx.strokeStyle = '#17151a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(hip[0] - 20, hip[1]);
        ctx.lineTo(chest[0] - 24, chest[1]);
        ctx.lineTo(chest[0] + 24, chest[1]);
        ctx.lineTo(hip[0] + 20, hip[1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (fighter.armor.id !== 'cloth') {
            ctx.fillStyle = '#3b3d43';
            ctx.beginPath();
            ctx.moveTo(chest[0] - 20, chest[1] + 5);
            ctx.lineTo(chest[0] + 20, chest[1] + 5);
            ctx.lineTo(hip[0] + 17, hip[1] - 8);
            ctx.lineTo(hip[0] - 17, hip[1] - 8);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i += 1) {
                ctx.beginPath();
                ctx.moveTo(chest[0] - 17, chest[1] + 13 + i * 10);
                ctx.lineTo(chest[0] + 17, chest[1] + 13 + i * 10);
                ctx.stroke();
            }
            ctx.fillStyle = accent;
            ctx.fillRect(chest[0] - 29, chest[1] - 2, 13, 15);
            ctx.fillRect(chest[0] + 16, chest[1] - 2, 13, 15);
        }
        ctx.fillStyle = accent;
        ctx.fillRect(hip[0] - 23, hip[1] - 8, 46, 9);
        ctx.fillRect(hip[0] - 4, hip[1] - 8, 8, 30);
    }

    function drawHead(ctx, fighter, current, accent) {
        const head = current.head;
        ctx.save();
        ctx.translate(head[0], head[1]);
        ctx.rotate(current.headTilt);
        circle(ctx, 0, 0, 19, '#c99f7c');
        ctx.fillStyle = '#17151a';
        ctx.beginPath();
        ctx.arc(0, -5, 20, Math.PI, Math.PI * 2);
        ctx.lineTo(18, -3);
        ctx.lineTo(-18, -3);
        ctx.closePath();
        ctx.fill();
        if (fighter.armor.id !== 'cloth') {
            ctx.fillStyle = '#3b3d43';
            ctx.beginPath();
            ctx.arc(0, -8, 23, Math.PI, Math.PI * 2);
            ctx.lineTo(25, -3);
            ctx.lineTo(-25, -3);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = accent;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-27, -4);
            ctx.lineTo(27, -4);
            ctx.stroke();
        } else {
            ctx.strokeStyle = accent;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(-19, -10);
            ctx.lineTo(19, -10);
            ctx.stroke();
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-17, -10);
            ctx.quadraticCurveTo(-35, -4 + Math.sin(fighter.x) * 3, -42, 10);
            ctx.stroke();
        }
        ctx.strokeStyle = '#17151a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(7, -1);
        ctx.lineTo(14, -1);
        ctx.stroke();
        ctx.restore();
    }

    function drawWeapon(ctx, fighter, current, accent) {
        const hand = current.frontHand;
        const weapon = fighter.weapon || { id: 'street' };
        ctx.save();
        ctx.translate(hand[0], hand[1]);
        ctx.rotate(current.weaponAngle);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#17151a';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.strokeStyle = '#6f4930';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        circle(ctx, 7, 0, 8, accent);
        if (weapon.id === 'street') {
            ctx.strokeStyle = '#17151a';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.lineTo(82, 0);
            ctx.stroke();
            ctx.strokeStyle = '#a87945';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(8, 0);
            ctx.lineTo(82, 0);
            ctx.stroke();
        } else {
            ctx.shadowColor = accent;
            ctx.shadowBlur = 14;
            ctx.fillStyle = '#d9e0e2';
            ctx.strokeStyle = accent;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(10, -4);
            ctx.lineTo(76, -3);
            ctx.lineTo(88, 0);
            ctx.lineTo(75, 4);
            ctx.lineTo(10, 4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;
        }
        ctx.restore();
    }

    function drawSlash(ctx, fighter, accent) {
        const attack = fighter.currentAttack;
        if (!attack || fighter.actionTime < attack.startup || fighter.actionTime > attack.startup + attack.active) {
            return;
        }
        const progress = clamp((fighter.actionTime - attack.startup) / attack.active, 0, 1);
        const heavy = attack.heavy || fighter.technique;
        ctx.save();
        ctx.globalAlpha = 0.35 + (1 - progress) * 0.45;
        ctx.strokeStyle = attack.color || accent;
        ctx.shadowColor = attack.color || accent;
        ctx.shadowBlur = heavy ? 24 : 12;
        for (let i = 0; i < 3; i += 1) {
            ctx.lineWidth = (heavy ? 10 : 6) - i * 2;
            ctx.beginPath();
            if (heavy) {
                ctx.moveTo(-62 + i * 8, -148 + i * 10);
                ctx.quadraticCurveTo(30, -132 + i * 8, 112, -28 + i * 9);
            } else {
                ctx.moveTo(-4 + i * 6, -112 + i * 8);
                ctx.quadraticCurveTo(48, -100 + i * 6, 92, -54 + i * 8);
            }
            ctx.stroke();
        }
        ctx.strokeStyle = '#f5e7c8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (heavy) {
            ctx.moveTo(-48, -140);
            ctx.quadraticCurveTo(38, -124, 104, -34);
        } else {
            ctx.moveTo(4, -106);
            ctx.quadraticCurveTo(48, -96, 86, -58);
        }
        ctx.stroke();
        ctx.restore();
    }

    function drawFighter(app, ctx, fighter, player) {
        const time = app.visualTime || 0;
        const current = getPose(fighter, time);
        const accent = fighter.color || (player ? '#d6b36a' : '#c65b47');
        const cloth = player ? '#d8cbb0' : '#293247';
        const pants = player ? '#273449' : '#1d2432';
        ctx.save();
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = '#100e12';
        ctx.beginPath();
        ctx.ellipse(fighter.x, GROUND + 5, 44, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fighter.flash > 0 ? 0.58 : 1;
        ctx.translate(fighter.x, fighter.y);
        ctx.scale(fighter.facing, 1);
        if (fighter.technique) {
            ctx.save();
            ctx.globalAlpha = 0.25 + Math.sin(time * 8) * 0.08;
            ctx.strokeStyle = fighter.technique.color;
            ctx.lineWidth = 5;
            ctx.shadowColor = fighter.technique.color;
            ctx.shadowBlur = 24;
            ctx.beginPath();
            ctx.arc(0, -70, 62, time * 2, time * 2 + Math.PI * 1.65);
            ctx.stroke();
            ctx.restore();
        }
        drawCape(ctx, fighter, current, accent, time);
        limb(ctx, current.hip, current.backKnee, current.backFoot, pants, 13);
        limb(ctx, current.chest, current.backElbow, current.backHand, cloth, 10);
        circle(ctx, current.backHand[0], current.backHand[1], 6, '#c99f7c');
        drawHakama(ctx, current, pants);
        drawBody(ctx, fighter, current, cloth, accent);
        limb(ctx, current.hip, current.frontKnee, current.frontFoot, pants, 14);
        limb(ctx, current.chest, current.frontElbow, current.frontHand, cloth, 11);
        circle(ctx, current.frontHand[0], current.frontHand[1], 7, '#c99f7c');
        drawHead(ctx, fighter, current, accent);
        drawWeapon(ctx, fighter, current, accent);
        if (fighter.blocking) {
            ctx.save();
            ctx.globalAlpha = 0.65;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 4;
            ctx.shadowColor = accent;
            ctx.shadowBlur = 18;
            ctx.beginPath();
            ctx.arc(30, -72, 48, -Math.PI / 2, Math.PI / 2);
            ctx.stroke();
            ctx.restore();
        }
        drawSlash(ctx, fighter, accent);
        ctx.restore();
    }

    function drawEvents(app, ctx) {
        app.model.events.forEach(event => {
            if (event.life === undefined) {
                return;
            }
            const alpha = clamp(event.life * 2.5, 0, 1);
            ctx.save();
            ctx.globalAlpha = alpha;
            if (event.type === 'land') {
                ctx.fillStyle = '#b7a98c';
                for (let i = 0; i < 5; i += 1) {
                    ctx.beginPath();
                    ctx.ellipse(event.x + (i - 2) * 13, GROUND - 3 - i % 2 * 4, 14 + (1 - alpha) * 14, 4, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
                return;
            }
            ctx.strokeStyle = event.color;
            ctx.lineWidth = event.type === 'technique' ? 6 : 3;
            ctx.shadowColor = event.color;
            ctx.shadowBlur = event.type === 'technique' ? 24 : 10;
            ctx.beginPath();
            ctx.arc(event.x, event.y, 12 + (1 - alpha) * 42, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 8; i += 1) {
                const angle = i * Math.PI / 4 + event.x * 0.01;
                const inner = 14 + (1 - alpha) * 20;
                const outer = inner + 20 * alpha;
                ctx.beginPath();
                ctx.moveTo(event.x + Math.cos(angle) * inner, event.y + Math.sin(angle) * inner);
                ctx.lineTo(event.x + Math.cos(angle) * outer, event.y + Math.sin(angle) * outer);
                ctx.stroke();
            }
            if (event.name || event.damage) {
                ctx.shadowBlur = 0;
                ctx.textAlign = 'center';
                ctx.font = 'bold 17px Georgia, serif';
                ctx.fillStyle = event.color;
                ctx.fillText(event.name || `-${event.damage}`, event.x, event.y - 32 - (1 - alpha) * 24);
            }
            ctx.restore();
        });
    }

    function drawBar(ctx, x, y, width, height, value, color, maxValue) {
        ctx.fillStyle = 'rgba(20, 18, 20, .88)';
        ctx.fillRect(x, y, width, height);
        ctx.fillStyle = color;
        ctx.fillRect(x + 2, y + 2, (width - 4) * clamp(value / maxValue, 0, 1), height - 4);
        ctx.strokeStyle = 'rgba(214, 179, 106, .65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, width, height);
    }

    function drawHUD(app, ctx) {
        const model = app.model;
        ctx.textAlign = 'left';
        ctx.font = 'bold 16px Georgia, serif';
        ctx.fillStyle = '#e8dcc2';
        ctx.fillText('САМУРАЙ', 45, 23);
        ctx.fillStyle = '#d6b36a';
        ctx.textAlign = 'right';
        ctx.fillText(model.enemy.label.toUpperCase(), WIDTH - 45, 23);
        ctx.textAlign = 'left';
        drawBar(ctx, 45, 32, 340, 18, model.player.health, '#d6b36a', model.player.maxHealth);
        drawBar(ctx, WIDTH - 385, 32, 340, 18, model.enemy.health, '#c65b47', model.enemy.maxHealth);
        drawBar(ctx, 45, 56, 340, 6, model.player.energy, '#8fa9b8', 100);
        drawBar(ctx, WIDTH - 385, 56, 340, 6, model.enemy.energy, '#8f3d35', 100);
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(214, 179, 106, .65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(WIDTH / 2, 72, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = 'bold 25px Georgia, serif';
        ctx.fillStyle = '#f1e5c9';
        ctx.fillText(String(Math.ceil(model.timeLeft)).padStart(2, '0'), WIDTH / 2, 81);
        ctx.font = '10px Georgia, serif';
        ctx.fillStyle = '#b7a98c';
        ctx.fillText('ДО КОНЦА БОЯ', WIDTH / 2, 108);
        ctx.textAlign = 'left';
    }

    function render(app, ctx) {
        const shake = app.shake || 0;
        const time = app.model.elapsed;
        const shakeX = shake ? Math.sin(time * 93) * shake : 0;
        const shakeY = shake ? Math.cos(time * 71) * shake * 0.5 : 0;
        ctx.save();
        ctx.translate(app.offsetX + shakeX, app.offsetY + shakeY);
        ctx.scale(app.scale, app.scale);
        drawBackground(app, ctx);
        drawPetals(app, ctx, false);
        drawFighter(app, ctx, app.model.enemy, false);
        drawFighter(app, ctx, app.model.player, true);
        drawEvents(app, ctx);
        drawPetals(app, ctx, true);
        drawHUD(app, ctx);
        ctx.restore();
    }

    const api = { render, getPose, blendPose, POSES };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.NightRingArt = api;
    }
})();
