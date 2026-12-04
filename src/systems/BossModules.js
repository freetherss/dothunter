import Phaser from 'phaser';
import Enemy from '../sprites/Enemy.js';
import { monsterStats } from '../config/gameConfig.js';

/**
 * 샌즈형 예고 기믹(70%) + 탄막(30%) 하이브리드 보스 패턴 모듈 시스템
 * 각 모듈은 독립적으로 조합 가능하며, 6스테이지부터 랜덤 조합 보스를 생성합니다.
 */
export const BOSS_MODULES = {
    gaster_laser: {
        id: 'gaster_laser',
        label: '예고레이저',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            boss.body.setVelocity(0, 0);

            const baseAngle = Phaser.Math.Angle.Between(boss.x, boss.y, scene.player.x, scene.player.y);
            const angles = isEnraged
                ? [baseAngle, baseAngle + 0.55, baseAngle - 0.55]
                : [baseAngle, baseAngle + Math.PI / 2];
            const length = 920;
            const warnMs = isEnraged ? 620 : 760;

            const warnGfx = boss.registerTelegraph(scene.add.graphics().setDepth(9));
            warnGfx.lineStyle(4, 0xff2244, 0.85);
            angles.forEach(ang => {
                warnGfx.lineBetween(
                    boss.x,
                    boss.y,
                    boss.x + Math.cos(ang) * length,
                    boss.y + Math.sin(ang) * length
                );
            });

            scene.tweens.add({
                targets: warnGfx,
                alpha: 0.25,
                duration: 120,
                yoyo: true,
                repeat: Math.floor(warnMs / 240)
            });

            boss.registerTimer(scene.time.delayedCall(warnMs, () => {
                if (warnGfx.active) warnGfx.destroy();
                if (!boss.active || scene.gameOver || !scene.player) return;

                scene.soundManager?.playShoot();
                scene.cameras.main.shake(140, 0.008);

                const beamGfx = boss.registerTelegraph(scene.add.graphics().setDepth(13));
                angles.forEach(ang => {
                    const ex = boss.x + Math.cos(ang) * length;
                    const ey = boss.y + Math.sin(ang) * length;

                    beamGfx.lineStyle(28, 0xff2255, 0.35);
                    beamGfx.lineBetween(boss.x, boss.y, ex, ey);
                    beamGfx.lineStyle(14, 0xff5577, 0.85);
                    beamGfx.lineBetween(boss.x, boss.y, ex, ey);
                    beamGfx.lineStyle(6, 0xffffff, 1);
                    beamGfx.lineBetween(boss.x, boss.y, ex, ey);

                    if (!scene.player.isInvincible) {
                        const line = new Phaser.Geom.Line(boss.x, boss.y, ex, ey);
                        const pCircle = new Phaser.Geom.Circle(scene.player.x, scene.player.y, 20);
                        if (Phaser.Geom.Intersects.LineToCircle(line, pCircle)) {
                            scene.handlePlayerDamage(16);
                        }
                    }
                });

                scene.tweens.add({
                    targets: beamGfx,
                    alpha: 0,
                    duration: 280,
                    onComplete: () => { if (beamGfx.active) beamGfx.destroy(); }
                });
            }));
        }
    },

    meteor_zone: {
        id: 'meteor_zone',
        label: '폭격장판',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            const maxW = scene.worldWidth || scene.cameras.main.width;
            const maxH = scene.worldHeight || scene.cameras.main.height;
            const count = isEnraged ? 6 : 4;
            const radius = isEnraged ? 66 : 56;
            const warnMs = isEnraged ? 740 : 880;

            const zones = [];
            for (let i = 0; i < count; i++) {
                const tx = i === 0
                    ? Phaser.Math.Clamp(scene.player.x, 60, maxW - 60)
                    : Phaser.Math.Clamp(scene.player.x + Phaser.Math.Between(-260, 260), 70, maxW - 70);
                const ty = i === 0
                    ? Phaser.Math.Clamp(scene.player.y, 70, maxH - 90)
                    : Phaser.Math.Clamp(scene.player.y + Phaser.Math.Between(-200, 200), 80, maxH - 100);

                const outer = boss.registerTelegraph(
                    scene.add.circle(tx, ty, radius, 0xff2222, 0.14).setStrokeStyle(3, 0xff3344, 0.9).setDepth(8)
                );
                const inner = boss.registerTelegraph(
                    scene.add.circle(tx, ty, 6, 0xff4422, 0.4).setDepth(8)
                );
                scene.tweens.add({
                    targets: inner,
                    scale: radius / 6,
                    duration: warnMs,
                    ease: 'Linear'
                });
                zones.push({ tx, ty, outer, inner });
            }

            boss.registerTimer(scene.time.delayedCall(warnMs, () => {
                zones.forEach(z => {
                    if (z.outer.active) z.outer.destroy();
                    if (z.inner.active) z.inner.destroy();
                });
                if (!boss.active || scene.gameOver || !scene.player) return;

                scene.soundManager?.playHit();
                scene.cameras.main.shake(120, 0.007);

                let hitPlayer = false;
                zones.forEach(({ tx, ty }) => {
                    scene.weaponSystem?.spawnExplosionFx(tx, ty, radius, 0xff3300);
                    if (!hitPlayer && !scene.player.isInvincible) {
                        if (Phaser.Math.Distance.Between(tx, ty, scene.player.x, scene.player.y) <= radius) {
                            hitPlayer = true;
                            scene.handlePlayerDamage(15);
                        }
                    }
                });
            }));
        }
    },

    charge_dash: {
        id: 'charge_dash',
        label: '광폭돌진',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            boss.body.setVelocity(0, 0);

            const angle = Phaser.Math.Angle.Between(boss.x, boss.y, scene.player.x, scene.player.y);
            const warnMs = isEnraged ? 480 : 620;
            const dashDist = 360;

            const pathGfx = boss.registerTelegraph(scene.add.graphics().setDepth(8));
            pathGfx.lineStyle(36, 0xff3344, 0.28);
            pathGfx.lineBetween(boss.x, boss.y, boss.x + Math.cos(angle) * dashDist, boss.y + Math.sin(angle) * dashDist);
            pathGfx.lineStyle(3, 0xff6677, 0.9);
            pathGfx.lineBetween(boss.x, boss.y, boss.x + Math.cos(angle) * dashDist, boss.y + Math.sin(angle) * dashDist);

            boss.registerTimer(scene.time.delayedCall(warnMs, () => {
                if (pathGfx.active) pathGfx.destroy();
                if (!boss.active || scene.gameOver) return;

                scene.soundManager?.playDash();
                const dashSpeed = isEnraged ? 580 : 460;
                scene.physics.velocityFromRotation(angle, dashSpeed, boss.body.velocity);

                boss.registerTimer(scene.time.delayedCall(480, () => {
                    if (!boss.active || scene.gameOver) return;
                    boss.body.setVelocity(0, 0);
                    scene.cameras.main.shake(90, 0.006);
                    // 돌진 종료 충격파 탄막
                    const count = isEnraged ? 10 : 8;
                    for (let i = 0; i < count; i++) {
                        boss._spawnBullet((360 / count) * i, 230);
                    }
                }));
            }));
        }
    },

    gravity_nova: {
        id: 'gravity_nova',
        label: '중력폭발',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            boss.body.setVelocity(0, 0);

            const radius = isEnraged ? 195 : 160;
            const warnMs = 950;

            const ring = boss.registerTelegraph(
                scene.add.circle(boss.x, boss.y, radius, 0x7722ff, 0.16).setStrokeStyle(4, 0xcc66ff, 0.95).setDepth(8)
            );
            const pullEvt = boss.registerTimer(scene.time.addEvent({
                delay: 30,
                repeat: Math.floor(warnMs / 30),
                callback: () => {
                    if (!boss.active || !scene.player || scene.gameOver || scene.isDashing) return;
                    const pullAngle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, boss.x, boss.y);
                    scene.player.x += Math.cos(pullAngle) * (isEnraged ? 3.2 : 2.3);
                    scene.player.y += Math.sin(pullAngle) * (isEnraged ? 3.2 : 2.3);
                }
            }));

            boss.registerTimer(scene.time.delayedCall(warnMs, () => {
                if (ring.active) ring.destroy();
                if (pullEvt) pullEvt.remove(false);
                if (!boss.active || scene.gameOver || !scene.player) return;

                scene.soundManager?.playMagic();
                scene.cameras.main.shake(150, 0.009);
                scene.weaponSystem?.spawnExplosionFx(boss.x, boss.y, radius, 0xaa44ff);

                if (!scene.player.isInvincible &&
                    Phaser.Math.Distance.Between(boss.x, boss.y, scene.player.x, scene.player.y) <= radius) {
                    scene.handlePlayerDamage(16);
                }
            }));
        }
    },

    spiral_barrage: {
        id: 'spiral_barrage',
        label: '나선탄막',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            const shots = isEnraged ? 20 : 14;
            let idx = 0;
            const startDeg = Phaser.Math.Between(0, 359);

            boss.registerTimer(scene.time.addEvent({
                delay: isEnraged ? 65 : 85,
                repeat: shots - 1,
                callback: () => {
                    if (!boss.active || scene.gameOver) return;
                    const deg = startDeg + idx * 24;
                    boss._spawnBullet(deg, isEnraged ? 245 : 210);
                    if (isEnraged) {
                        boss._spawnBullet(deg + 180, 245);
                    }
                    idx++;
                }
            }));
        }
    },

    ring_burst: {
        id: 'ring_burst',
        label: '교차원형탄',
        execute(boss, scene, isEnraged) {
            if (!boss.active || !scene.player) return;
            const waves = isEnraged ? 3 : 2;
            const count = 12;

            for (let w = 0; w < waves; w++) {
                boss.registerTimer(scene.time.delayedCall(w * 280, () => {
                    if (!boss.active || scene.gameOver) return;
                    const offset = w * 15;
                    for (let i = 0; i < count; i++) {
                        boss._spawnBullet(i * (360 / count) + offset, isEnraged ? 235 : 200);
                    }
                }));
            }
        }
    },

    minion_summon: {
        id: 'minion_summon',
        label: '졸개소환',
        execute(boss, scene, isEnraged) {
            if (!boss.active || scene.gameOver) return;
            const maxToSpawn = isEnraged ? 4 : 3;
            const stageTypes = scene.stageManager?.activeConfig?.monsterTypes || ['green-slime', 'tiny-goblin'];
            const hpMult = scene.stageManager?.activeConfig?.hpMultiplier || 1;

            const maxW = scene.worldWidth || scene.cameras.main.width;
            const maxH = scene.worldHeight || scene.cameras.main.height;
            for (let i = 0; i < maxToSpawn; i++) {
                if (scene.enemies.getLength() >= scene.enemies.maxSize) break;
                const key = Phaser.Utils.Array.GetRandom(stageTypes);
                const base = monsterStats[key] || { hp: 35, score: 15, moveSpeed: 105, aiType: 'chase', scale: 1.35 };
                const angle = (Math.PI * 2 / maxToSpawn) * i;
                const sx = Phaser.Math.Clamp(boss.x + Math.cos(angle) * 90, 40, maxW - 40);
                const sy = Phaser.Math.Clamp(boss.y + Math.sin(angle) * 90, 50, maxH - 60);
                const minion = new Enemy(scene, sx, sy, key, { ...base, hp: Math.ceil(base.hp * hpMult * 0.7) });
                scene.enemies.add(minion);
            }
            scene.soundManager?.playMagic();
        }
    }
};

export const ALL_BOSS_MODULE_IDS = Object.keys(BOSS_MODULES);

const RANDOM_PREFIXES = ['혼돈의', '차원의', '폭주한', '심연의', '기계화된', '불멸의', '광기의'];
const RANDOM_TITLES = ['파괴자', '군주', '포식자', '수호신', '오버로드', '재앙'];

/**
 * 6스테이지 이상에서 매번 새로운 기믹 조합과 외형으로 생성되는 랜덤 조합형 보스
 */
export function generateRandomBoss(stageNumber = 6) {
    const extraStages = Math.max(1, stageNumber - 5);
    const moduleCount = Math.min(4, 3 + Math.floor(extraStages / 3));
    const modules = Phaser.Utils.Array.Shuffle([...ALL_BOSS_MODULE_IDS]).slice(0, moduleCount);

    const prefix = Phaser.Utils.Array.GetRandom(RANDOM_PREFIXES);
    const title = Phaser.Utils.Array.GetRandom(RANDOM_TITLES);
    const hp = Math.round(6500 * (1 + extraStages * 0.35));

    return {
        name: `${prefix} ${title} Mk.${extraStages}`,
        frame: Phaser.Math.Between(0, 3),
        tint: Phaser.Display.Color.RandomRGB(150, 255).color,
        hp,
        score: 3000 + extraStages * 600,
        moveSpeed: Math.min(220, 165 + extraStages * 8),
        modules,
        isRandomCombo: true
    };
}

export function getModuleLabels(moduleIds = []) {
    return moduleIds.map(id => BOSS_MODULES[id]?.label || id);
}
