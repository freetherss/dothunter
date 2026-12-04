import Phaser from 'phaser';
import { weaponStats, itemMap } from '../config/gameConfig.js';
import { getRarityInfo } from '../config/weaponTraits.js';

/**
 * 플레이어의 무기 공격(기본 무기 18종 + 절차적 조합 무기) 및 도트 이펙트를 처리하는 시스템
 */
export default class WeaponSystem {
    constructor(scene) {
        this.scene = scene;
        this.lastAttackTime = 0;
        this.attackCounter = 0;
        this.activeTurrets = 0;
    }

    /**
     * 풀링(Object Pool)에서 꺼낸 투사체의 텍스처·물리·커스텀 상태를 깨끗하게 초기화
     */
    initBullet(bullet, {
        texture = 'bullet_effect',
        frame = undefined,
        scale = 0.125,
        bodySize = 16,
        damage = 1,
        pierce = false,
        isHoming = false,
        tint = null,
        onHitTraits = null,
        traitStacks = null,
        bounce = false,
        angularVelocity = 0,
        spiral = false,
        bonusCritChance = 0,
        bonusCritMult = 0
    } = {}) {
        bullet.setActive(true).setVisible(true).setAlpha(1).setRotation(0);
        if (frame !== undefined) {
            bullet.setTexture(texture, frame);
        } else {
            bullet.setTexture(texture);
        }
        bullet.setScale(scale);
        if (tint !== null && tint !== undefined) {
            bullet.setTint(tint);
        } else {
            bullet.clearTint();
        }
        if (bullet.body) {
            bullet.body.enable = true;
            bullet.body.setSize(bodySize, bodySize, true);
            bullet.body.setVelocity(0, 0);
            bullet.body.setAngularVelocity(angularVelocity);
            bullet.body.setCollideWorldBounds(Boolean(bounce));
            bullet.body.setBounce(bounce ? 1 : 0, bounce ? 1 : 0);
        }
        bullet.customDamage = damage;
        bullet.pierce = Boolean(pierce);
        bullet.isHoming = Boolean(isHoming);
        bullet.onHitTraits = onHitTraits;
        bullet.traitStacks = traitStacks;
        bullet.isSpiral = Boolean(spiral);
        bullet.spiralBirth = this.scene.time.now;
        bullet.spiralBaseAngle = 0;
        bullet.spiralSpeed = 480;
        bullet.bonusCritChance = bonusCritChance;
        bullet.bonusCritMult = bonusCritMult;
        bullet.hitCooldowns = new Map();
        return bullet;
    }

    /**
     * 5단계로 꺾이는 지그재그 2중 발광 번개 연출
     */
    drawZigzagLightning(x1, y1, x2, y2, color = 0xffff44) {
        const scene = this.scene;
        const segments = 5;
        const pts = [{ x: x1, y: y1 }];
        for (let i = 1; i < segments; i++) {
            const t = i / segments;
            const jitter = 18;
            pts.push({
                x: Phaser.Math.Linear(x1, x2, t) + Phaser.Math.Between(-jitter, jitter),
                y: Phaser.Math.Linear(y1, y2, t) + Phaser.Math.Between(-jitter, jitter)
            });
        }
        pts.push({ x: x2, y: y2 });

        const g = scene.add.graphics().setDepth(12);
        // 외곽 글로우
        g.lineStyle(6, color, 0.45);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
        g.strokePath();
        // 내부 흰색 코어
        g.lineStyle(2, 0xffffff, 1);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
        g.strokePath();

        scene.tweens.add({
            targets: g,
            alpha: 0,
            duration: 150,
            onComplete: () => g.destroy()
        });
    }

    /**
     * 팽창하는 충격파 링 + 중심 플래시 폭발 연출 (보스 대상일 때는 가림 방지를 위해 하단 레이어 & 저알파 링 사용)
     */
    spawnExplosionFx(x, y, radius = 90, color = 0xff6600, { isBossTarget = false } = {}) {
        const scene = this.scene;
        const baseDepth = isBossTarget ? 4 : 11;
        const flashAlpha = isBossTarget ? 0.16 : 0.35;
        const ringFillAlpha = isBossTarget ? 0.02 : 0.06;
        const strokeAlpha = isBossTarget ? 0.65 : 0.9;
        const strokeWidth = isBossTarget ? 3 : 4;

        const flash = scene.add.circle(x, y, radius * (isBossTarget ? 0.32 : 0.4), 0xffffaa, flashAlpha).setDepth(baseDepth);
        const ring = scene.add.circle(x, y, radius * 0.25, color, ringFillAlpha)
            .setStrokeStyle(strokeWidth, color, strokeAlpha)
            .setDepth(baseDepth + 0.5);

        if (!isBossTarget) {
            scene.spawnHitParticles?.(x, y, color);
        }

        scene.tweens.add({
            targets: flash,
            scale: isBossTarget ? 1.3 : 1.5,
            alpha: 0,
            duration: 140,
            ease: 'Power2',
            onComplete: () => flash.destroy()
        });
        scene.tweens.add({
            targets: ring,
            scale: 4.0,
            alpha: 0,
            duration: 200,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy()
        });
    }

    performAttack(pointer) {
        const scene = this.scene;
        if (scene.gameOver || scene.upgradeSystem?.isChoosing || !scene.player) return;

        const now = scene.time.now;
        const rawWeapon = scene.fixedWeapon || scene.weaponInventory[0] || 'gun';
        const isProc = typeof rawWeapon === 'object' && rawWeapon.isProcedural;
        const weapon = (!isProc && typeof rawWeapon === 'object' && rawWeapon.key) ? rawWeapon.key : rawWeapon;
        const baseCooldown = isProc ? rawWeapon.cooldown : (weaponStats[weapon]?.cooldown ?? 300);
        const cooldown = baseCooldown * (scene.upgradeSystem?.cooldownMultiplier ?? 1);
        if (now - this.lastAttackTime < cooldown) return;
        this.lastAttackTime = now;

        const invRarityMult = (!isProc && typeof rawWeapon === 'object' && rawWeapon.rarity)
            ? getRarityInfo(rawWeapon.rarity).damageMult
            : 1.0;

        // 초근접(42px 이내) 밀착 몬스터 타격 보정
        this.hitPointBlankEnemies(
            isProc ? rawWeapon.damage : Math.round((weaponStats[weapon]?.damage ?? 1) * invRarityMult),
            isProc ? rawWeapon.traits : null,
            isProc ? rawWeapon.traitStacks : null
        );

        if (isProc) {
            this.performProceduralAttack(pointer, rawWeapon);
            return;
        }

        if (weapon === 'gun') {
            this.fireBullet(pointer, 550, weaponStats.gun.damage, false, 0xffd700);
            scene.soundManager?.playShoot();
        } else if (weapon === 'magic') {
            this.fireHomingMissile();
            scene.soundManager?.playMagic();
        } else if (weapon === 'sword') {
            this.swingSword(pointer);
            scene.soundManager?.playSword();
        } else if (weapon === 'shotgun') {
            this.fireSpreadBullets(pointer, 5, 10, weaponStats.shotgun.damage, false, itemMap.shotgun.frame);
            scene.soundManager?.playShoot();
        } else if (weapon === 'smg') {
            this.fireBullet(pointer, 650, weaponStats.smg.damage, false, 0xffee66);
            scene.soundManager?.playShoot();
        } else if (weapon === 'sniper') {
            this.fireBullet(pointer, 900, weaponStats.sniper.damage, true, 0x66ccff);
            scene.soundManager?.playShoot();
        } else if (weapon === 'boomerang') {
            this.fireBoomerang(pointer, weaponStats.boomerang.damage, itemMap.boomerang.frame);
            scene.soundManager?.playSword();
        } else if (weapon === 'flamethrower') {
            this.fireFlame(pointer);
            scene.soundManager?.playHit();
        } else if (weapon === 'lightning') {
            this.castLightning();
            scene.soundManager?.playMagic();
        } else if (weapon === 'bomb') {
            this.throwBomb(pointer);
            scene.soundManager?.playShoot();
        } else if (weapon === 'gunblade') {
            this.swingSword(pointer, weaponStats.gunblade.damage);
            this.fireSpreadBullets(pointer, 3, 15, weaponStats.gunblade.damage);
            scene.soundManager?.playSword();
            scene.soundManager?.playShoot();
        } else if (weapon === 'arcane_rifle') {
            this.fireBullet(pointer, 550, weaponStats.arcane_rifle.damage);
            this.fireHomingMissile();
            scene.soundManager?.playShoot();
            scene.soundManager?.playMagic();
        } else if (weapon === 'rune_blade') {
            this.swingSword(pointer, weaponStats.rune_blade.damage, 100);
            this.fireHomingMissile();
            this.fireHomingMissile();
            scene.soundManager?.playSword();
            scene.soundManager?.playMagic();
        } else if (weapon === 'railgun_scatter') {
            this.fireSpreadBullets(pointer, 3, 12, weaponStats.railgun_scatter.damage, true);
            scene.soundManager?.playShoot();
        } else if (weapon === 'napalm_launcher') {
            this.fireFlame(pointer);
            this.throwBomb(pointer);
            scene.soundManager?.playShoot();
        } else if (weapon === 'shuriken') {
            this.fireSpreadBullets(pointer, 2, 10, weaponStats.shuriken.damage, false, itemMap.shuriken.frame);
            scene.soundManager?.playSword();
        } else if (weapon === 'bow') {
            this.fireBullet(pointer, 580, weaponStats.bow.damage, false, 0xff5577);
            scene.soundManager?.playMagic();
        } else if (weapon === 'crossbow') {
            this.fireBullet(pointer, 820, weaponStats.crossbow.damage, true, 0xddddff);
            scene.soundManager?.playSword();
        } else if (weapon === 'axe') {
            this.fireBoomerang(pointer, weaponStats.axe.damage, itemMap.axe.frame);
            scene.soundManager?.playSword();
        } else if (weapon === 'spear') {
            this.fireBullet(pointer, 680, weaponStats.spear.damage, true, 0x66e0ff);
            scene.soundManager?.playSword();
        } else if (weapon === 'hammer') {
            this.throwBomb(pointer, weaponStats.hammer.damage, 105);
            scene.soundManager?.playHit();
        } else if (weapon === 'dagger') {
            this.fireSpreadBullets(pointer, 2, 8, weaponStats.dagger.damage, false, itemMap.dagger.frame);
            scene.soundManager?.playSword();
        } else if (weapon === 'laser_gun') {
            this.fireBullet(pointer, 950, weaponStats.laser_gun.damage, true, 0x44ffaa);
            scene.soundManager?.playMagic();
        } else {
            this.fireBullet(pointer);
            scene.soundManager?.playShoot();
        }
    }

    hitPointBlankEnemies(damage = 1, traits = null, traitStacks = null) {
        const scene = this.scene;
        if (!scene.player) return;
        const px = scene.player.x;
        const py = scene.player.y;
        const range = 42;
        scene.enemies?.children?.each(enemy => {
            if (enemy.active && Phaser.Math.Distance.Between(px, py, enemy.x, enemy.y) <= range) {
                scene.handleDamage?.(enemy, damage);
                if (traits) scene.triggerOnHitTraits?.({ onHitTraits: traits, traitStacks, customDamage: damage }, enemy);
            }
        });
        scene.bossGroup?.children?.each(boss => {
            if (boss.active && Phaser.Math.Distance.Between(px, py, boss.x, boss.y) <= range + 24) {
                scene.handleDamage?.(boss, damage);
                if (traits) scene.triggerOnHitTraits?.({ onHitTraits: traits, traitStacks, customDamage: damage }, boss);
            }
        });
    }

    fireSpreadBullets(pointer, count = 3, spreadDeg = 15, damage = 1, pierce = false, weaponFrame = null) {
        const scene = this.scene;
        const baseAngle = Phaser.Math.RadToDeg(
            Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY)
        );
        const startOffset = -((count - 1) * spreadDeg) / 2;

        for (let i = 0; i < count; i++) {
            const bullet = scene.bullets.get(scene.player.x, scene.player.y);
            if (!bullet) continue;
            if (weaponFrame !== null) {
                this.initBullet(bullet, {
                    texture: 'weapon_sprites',
                    frame: weaponFrame,
                    scale: 0.9,
                    bodySize: 20,
                    damage,
                    pierce,
                    angularVelocity: 760
                });
            } else {
                this.initBullet(bullet, {
                    texture: pierce ? 'fx_bolt' : 'fx_spark',
                    scale: pierce ? 1.0 : 0.95,
                    bodySize: 16,
                    damage,
                    pierce,
                    tint: pierce ? 0xff5555 : 0xffdd66,
                    angularVelocity: pierce ? 0 : 420
                });
            }
            const angleDeg = baseAngle + startOffset + i * spreadDeg;
            if (weaponFrame === null) bullet.setRotation(Phaser.Math.DegToRad(angleDeg));
            scene.physics.velocityFromAngle(angleDeg, pierce ? 750 : 520, bullet.body.velocity);
            scene.time.delayedCall(2000, () => {
                if (bullet.active) bullet.destroy();
            });
        }
    }

    fireBoomerang(pointer, customDamage = null, weaponFrame = null) {
        const scene = this.scene;
        const proj = scene.bullets.get(scene.player.x, scene.player.y);
        if (!proj) return;

        this.initBullet(proj, {
            texture: 'weapon_sprites',
            frame: weaponFrame ?? itemMap.boomerang.frame,
            scale: 1.15,
            bodySize: 24,
            damage: customDamage ?? weaponStats.boomerang.damage,
            pierce: true,
            angularVelocity: 840
        });

        const angle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        scene.physics.velocityFromRotation(angle, 420, proj.body.velocity);

        scene.time.delayedCall(400, () => {
            if (!proj.active || !scene.player) return;
            const retAngle = Phaser.Math.Angle.Between(proj.x, proj.y, scene.player.x, scene.player.y);
            scene.physics.velocityFromRotation(retAngle, 460, proj.body.velocity);
        });
        scene.time.delayedCall(1000, () => {
            if (proj.active) proj.destroy();
        });
    }

    fireFlame(pointer) {
        const scene = this.scene;
        const flame = scene.bullets.get(scene.player.x, scene.player.y);
        if (!flame) return;

        this.initBullet(flame, {
            texture: 'fx_flame',
            scale: 0.75,
            bodySize: 20,
            damage: weaponStats.flamethrower.damage,
            pierce: true
        });

        const baseAngle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        const jitter = Phaser.Math.FloatBetween(-0.22, 0.22);
        scene.physics.velocityFromRotation(baseAngle + jitter, 320, flame.body.velocity);

        scene.tweens.add({
            targets: flame,
            scale: 1.65,
            alpha: 0.2,
            duration: 300,
            onComplete: () => { if (flame.active) flame.destroy(); }
        });
    }

    castLightning(customDamage = null, tint = 0xffff44, traits = null, traitStacks = null) {
        const scene = this.scene;
        const damage = customDamage ?? weaponStats.lightning.damage;
        const chainStack = traitStacks?.chainLightning || 1;
        const maxTargets = chainStack >= 2 ? 6 : 3;
        const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()]
            .filter(t => t.active && Phaser.Math.Distance.Between(scene.player.x, scene.player.y, t.x, t.y) <= 340)
            .slice(0, maxTargets);

        if (targets.length === 0) return;

        for (const target of targets) {
            this.drawZigzagLightning(scene.player.x, scene.player.y, target.x, target.y, tint ?? 0xffff44);
            scene.handleDamage(target, damage);
            if (traits) scene.triggerOnHitTraits?.({ onHitTraits: traits, traitStacks, customDamage: damage }, target);
        }
    }

    throwBomb(pointer, customDamage = null, radius = 110, traits = null, traitStacks = null) {
        const scene = this.scene;
        const damage = customDamage ?? weaponStats.bomb.damage;
        const bomb = scene.add.sprite(scene.player.x, scene.player.y, 'fx_orb').setScale(1.1).setTint(0xff6633).setDepth(8);
        scene.physics.add.existing(bomb);
        bomb.body.setAngularVelocity(500);
        const angle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        scene.physics.velocityFromRotation(angle, 300, bomb.body.velocity);

        scene.time.delayedCall(650, () => {
            if (!bomb.active) return;
            const bx = bomb.x;
            const by = bomb.y;
            bomb.destroy();

            this.spawnExplosionFx(bx, by, radius, 0xff5500);

            const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);
            for (const target of targets) {
                if (Phaser.Math.Distance.Between(bx, by, target.x, target.y) <= radius) {
                    scene.handleDamage(target, damage);
                    if (traits) scene.triggerOnHitTraits?.({ onHitTraits: traits, traitStacks, customDamage: damage }, target);
                }
            }
        });
    }

    fireBullet(pointer, speed = 500, damage = null, pierce = false, tint = null) {
        const scene = this.scene;
        const bullet = scene.bullets.get(scene.player.x, scene.player.y);
        if (!bullet) return;

        this.initBullet(bullet, {
            texture: pierce ? 'fx_bolt' : 'fx_spark',
            scale: pierce ? 1.15 : 1.0,
            bodySize: 16,
            damage: damage ?? weaponStats.gun.damage,
            pierce,
            tint: tint ?? (pierce ? 0x66e0ff : 0xffee88),
            angularVelocity: pierce ? 0 : 480
        });

        const angle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        bullet.setRotation(angle);
        scene.physics.velocityFromRotation(angle, speed, bullet.body.velocity);

        scene.time.delayedCall(2000, () => {
            if (bullet.active) bullet.destroy();
        });
    }

    fireHomingMissile() {
        const scene = this.scene;
        const missile = scene.missiles.get(scene.player.x, scene.player.y);
        if (!missile) return;

        missile.setActive(true).setVisible(true);
        missile.setTexture('fx_orb').setScale(0.95).setTint(0xaa88ff);
        missile.body.setSize(16, 16, true);

        const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);
        let closestTarget = null;
        let minDist = Infinity;

        for (const target of targets) {
            const dist = Phaser.Math.Distance.Between(scene.player.x, scene.player.y, target.x, target.y);
            if (dist < minDist) {
                minDist = dist;
                closestTarget = target;
            }
        }

        missile.target = closestTarget;
        if (!closestTarget) {
            const angle = scene.player.lastDirection.angle();
            scene.physics.velocityFromRotation(angle, 300, missile.body.velocity);
        }

        scene.time.delayedCall(3000, () => {
            if (missile.active) missile.destroy();
        });
    }

    swingSword(pointer, customDamage = null, waveScale = 1.15, traits = null, waveCount = 1, tint = 0x66eeff, traitStacks = null) {
        const scene = this.scene;
        const baseAngle = Phaser.Math.RadToDeg(
            Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY)
        );
        const swordDamage = customDamage ?? weaponStats.sword.damage;
        const spreadDeg = 18;
        const startOffset = -((waveCount - 1) * spreadDeg) / 2;

        for (let i = 0; i < waveCount; i++) {
            const wave = scene.bullets.get(scene.player.x, scene.player.y);
            if (!wave) continue;

            const scale = typeof waveScale === 'number' && waveScale > 5 ? (waveScale >= 120 ? 1.6 : 1.15) : waveScale;
            this.initBullet(wave, {
                texture: 'fx_slash_wave',
                scale,
                bodySize: Math.round(44 * scale),
                damage: swordDamage,
                pierce: true,
                tint,
                onHitTraits: traits,
                traitStacks
            });

            const angleDeg = baseAngle + startOffset + i * spreadDeg;
            wave.setRotation(Phaser.Math.DegToRad(angleDeg));
            scene.physics.velocityFromAngle(angleDeg, 520, wave.body.velocity);

            scene.tweens.add({
                targets: wave,
                scaleX: scale * 1.25,
                scaleY: scale * 1.35,
                alpha: 0.15,
                duration: 620,
                ease: 'Quad.easeOut',
                onComplete: () => { if (wave.active) wave.destroy(); }
            });
        }
    }

    spawnMiniTurret(x, y, damage, tint = 0x38bdf8, stack = 1) {
        const scene = this.scene;
        if (this.activeTurrets >= 3 || scene.gameOver) return;
        this.activeTurrets++;

        const base = scene.add.circle(x, y, 13, 0x1e293b, 0.92)
            .setStrokeStyle(2, tint || 0x38bdf8, 1)
            .setDepth(5);
        const core = scene.add.circle(x, y, 5, tint || 0x38bdf8, 1).setDepth(6);

        const fireEvt = scene.time.addEvent({
            delay: stack >= 2 ? 320 : 450,
            repeat: stack >= 2 ? 12 : 8,
            callback: () => {
                if (!base.active || scene.gameOver) return;
                const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);
                if (targets.length === 0) return;
                let nearest = null;
                let minDist = 360;
                for (const t of targets) {
                    const d = Phaser.Math.Distance.Between(x, y, t.x, t.y);
                    if (d < minDist) {
                        minDist = d;
                        nearest = t;
                    }
                }
                if (!nearest) return;
                const b = scene.bullets.get(x, y);
                if (!b) return;
                this.initBullet(b, {
                    texture: 'fx_bolt',
                    scale: 0.9,
                    bodySize: 12,
                    damage: Math.max(8, Math.round(damage)),
                    tint: tint || 0x38bdf8
                });
                const ang = Phaser.Math.Angle.Between(x, y, nearest.x, nearest.y);
                b.setRotation(ang);
                scene.physics.velocityFromRotation(ang, 560, b.body.velocity);
                scene.time.delayedCall(900, () => { if (b.active) b.destroy(); });
            }
        });

        scene.time.delayedCall(stack >= 2 ? 4400 : 3800, () => {
            fireEvt.remove(false);
            if (base.active) base.destroy();
            if (core.active) core.destroy();
            this.activeTurrets = Math.max(0, this.activeTurrets - 1);
        });
    }

    performProceduralAttack(pointer, weapon, isExtraCast = false) {
        const scene = this.scene;
        if (!scene.player || scene.gameOver) return;

        const traits = new Set(weapon.traits || []);
        const stacks = weapon.traitStacks || {};
        const chaosStack = stacks.chaosSpread || (traits.has('chaosSpread') ? 1 : 0);
        const giantStack = stacks.giant || (traits.has('giant') ? 1 : 0);
        const isGiant = giantStack >= 1;
        const giantBoost = giantStack >= 2 ? 1.35 : 1.0;
        const pierce = traits.has('pierce');
        const isHoming = traits.has('homing');
        const isSpiral = traits.has('spiral');
        const hasBackshot = traits.has('backshot');

        // 신규 특성: 광전사(잃은 체력 비례 증폭), 과부하(N번째 일격 강화), 급소강타
        let effectiveDamage = weapon.damage;
        let effectiveTint = weapon.tint;
        if (traits.has('berserk') && scene.player.maxHealth > 0) {
            const missingRatio = Phaser.Math.Clamp(1 - (scene.player.health / scene.player.maxHealth), 0, 1);
            const berserkStack = stacks.berserk || 1;
            effectiveDamage = Math.round(effectiveDamage * (1 + missingRatio * (0.65 + (berserkStack - 1) * 0.25)));
        }

        let isOverdriveShot = false;
        if (!isExtraCast) {
            this.attackCounter++;
            if (traits.has('overdrive')) {
                const odStack = stacks.overdrive || 1;
                const interval = odStack >= 3 ? 3 : (odStack >= 2 ? 4 : 5);
                if (this.attackCounter % interval === 0) {
                    isOverdriveShot = true;
                    effectiveDamage = Math.round(effectiveDamage * (odStack >= 2 ? 2.5 : 2.1));
                    effectiveTint = 0xffdd44;
                    scene.cameras.main.shake(45, 0.003);
                }
            }
            // 연속시전 (doubleCast)
            if (traits.has('doubleCast')) {
                const dcStack = stacks.doubleCast || 1;
                if (Math.random() < (0.28 + (dcStack - 1) * 0.16)) {
                    scene.time.delayedCall(95, () => {
                        if (!scene.gameOver && scene.player?.active) {
                            this.performProceduralAttack(pointer, weapon, true);
                        }
                    });
                }
            }
            // 포탑소환 (miniTurret)
            if (traits.has('miniTurret')) {
                const mtStack = stacks.miniTurret || 1;
                if (Math.random() < (0.2 + (mtStack - 1) * 0.08)) {
                    this.spawnMiniTurret(scene.player.x, scene.player.y, effectiveDamage * 0.65, effectiveTint, mtStack);
                }
            }
        }

        const critStack = stacks.critMastery || (traits.has('critMastery') ? 1 : 0);
        const bonusCritChance = critStack * 0.18;
        const bonusCritMult = critStack * 0.45;
        const dmgOpts = { bonusCritChance, bonusCritMult, traits: weapon.traits, traitStacks: stacks };

        const baseSpreadCount = chaosStack >= 2
            ? Phaser.Math.Between(5, 8)
            : (chaosStack === 1 ? Phaser.Math.Between(3, 6) : (weapon.baseForm === 'spread' ? 4 : 1));
        const count = baseSpreadCount;

        if (weapon.baseForm === 'lightning') {
            this.castLightning(effectiveDamage, effectiveTint, weapon.traits, stacks);
            scene.soundManager?.playMagic();
            return;
        }

        if (weapon.baseForm === 'sword') {
            const waveCount = chaosStack >= 2 ? 5 : (chaosStack === 1 ? 3 : 1);
            this.swingSword(pointer, effectiveDamage, (isGiant ? 1.65 : 1.2) * giantBoost, weapon.traits, waveCount, effectiveTint, stacks);
            if (hasBackshot) {
                const backPtr = {
                    worldX: scene.player.x * 2 - pointer.worldX,
                    worldY: scene.player.y * 2 - pointer.worldY
                };
                this.swingSword(backPtr, Math.round(effectiveDamage * 0.8), (isGiant ? 1.4 : 1.05) * giantBoost, weapon.traits, 1, effectiveTint, stacks);
            }
            scene.soundManager?.playSword();
            return;
        }

        if (weapon.baseForm === 'bomb') {
            const explodeBonus = (stacks.explodeOnHit || 0) >= 2 ? 1.4 : 1.0;
            this.throwBomb(pointer, effectiveDamage, Math.round((isGiant ? 160 : 110) * giantBoost * explodeBonus), weapon.traits, stacks);
            scene.soundManager?.playShoot();
            return;
        }

        if (weapon.baseForm === 'orbit') {
            const orbitCount = chaosStack >= 2 ? 6 : (chaosStack === 1 ? 4 : 2);
            for (let i = 0; i < orbitCount; i++) {
                const orb = scene.bullets.get(scene.player.x, scene.player.y);
                if (!orb) continue;
                this.initBullet(orb, {
                    texture: weapon.frame !== undefined ? 'weapon_sprites' : 'fx_orb',
                    frame: weapon.frame,
                    scale: (isGiant ? 1.55 : 1.1) * giantBoost,
                    bodySize: Math.round(22 * giantBoost),
                    damage: effectiveDamage,
                    pierce: true,
                    tint: effectiveTint,
                    onHitTraits: weapon.traits,
                    traitStacks: stacks,
                    angularVelocity: 540,
                    bonusCritChance,
                    bonusCritMult
                });
                const startAngle = (Math.PI * 2 / orbitCount) * i;
                const radius = Math.round((isGiant ? 115 : 80) * giantBoost);
                const evt = scene.time.addEvent({
                    delay: 16,
                    repeat: 110,
                    callback: () => {
                        if (!orb.active || !scene.player) { evt.remove(); return; }
                        const a = startAngle + evt.getRepeatCount() * -0.14;
                        orb.setPosition(scene.player.x + Math.cos(a) * radius, scene.player.y + Math.sin(a) * radius);
                    }
                });
                scene.time.delayedCall(1800, () => {
                    evt.remove();
                    if (orb.active) orb.destroy();
                });
            }
            scene.soundManager?.playMagic();
            return;
        }

        if (weapon.baseForm === 'laser') {
            const baseAngle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
            const angles = hasBackshot ? [baseAngle, baseAngle + Math.PI] : [baseAngle];
            const length = giantStack >= 2 ? 900 : (isGiant ? 750 : 550);
            const color = effectiveTint || 0x00ffff;
            const hitRadius = Math.round((isGiant ? 34 : 24) * giantBoost);

            angles.forEach(angle => {
                const endX = scene.player.x + Math.cos(angle) * length;
                const endY = scene.player.y + Math.sin(angle) * length;

                const gfx = scene.add.graphics().setDepth(12);
                gfx.lineStyle(Math.round((isGiant ? 22 : 14) * giantBoost), color, 0.35);
                gfx.lineBetween(scene.player.x, scene.player.y, endX, endY);
                gfx.lineStyle(Math.round((isGiant ? 12 : 7) * giantBoost), color, 0.85);
                gfx.lineBetween(scene.player.x, scene.player.y, endX, endY);
                gfx.lineStyle(Math.round((isGiant ? 5 : 3) * giantBoost), 0xffffff, 1);
                gfx.lineBetween(scene.player.x, scene.player.y, endX, endY);

                const muzzle = scene.add.circle(scene.player.x + Math.cos(angle) * 20, scene.player.y + Math.sin(angle) * 20, Math.round((isGiant ? 18 : 12) * giantBoost), 0xffffff, 0.9).setDepth(13);
                scene.tweens.add({
                    targets: [gfx, muzzle],
                    alpha: 0,
                    duration: 160,
                    onComplete: () => { gfx.destroy(); muzzle.destroy(); }
                });

                const line = new Phaser.Geom.Line(scene.player.x, scene.player.y, endX, endY);
                scene.enemies?.children?.each(enemy => {
                    if (!enemy.active) return;
                    const circle = new Phaser.Geom.Circle(enemy.x, enemy.y, hitRadius);
                    if (Phaser.Geom.Intersects.LineToCircle(line, circle)) {
                        scene.handleDamage?.(enemy, effectiveDamage, isOverdriveShot ? '#ffdd44' : null, dmgOpts);
                        scene.triggerOnHitTraits?.({ onHitTraits: weapon.traits, traitStacks: stacks, customDamage: effectiveDamage, rotation: angle }, enemy);
                    }
                });
                scene.bossGroup?.children?.each(boss => {
                    if (!boss.active) return;
                    const bossCircle = new Phaser.Geom.Circle(boss.x, boss.y, hitRadius + 28);
                    if (Phaser.Geom.Intersects.LineToCircle(line, bossCircle)) {
                        scene.handleDamage?.(boss, effectiveDamage, isOverdriveShot ? '#ffdd44' : null, dmgOpts);
                        scene.triggerOnHitTraits?.({ onHitTraits: weapon.traits, traitStacks: stacks, customDamage: effectiveDamage, rotation: angle }, boss);
                    }
                });
            });
            scene.soundManager?.playShoot();
            return;
        }

        const baseAngle = Phaser.Math.RadToDeg(
            Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY)
        );
        const dirOffsets = hasBackshot ? [0, 180] : [0];

        for (const dirOff of dirOffsets) {
            const shotCount = dirOff === 0 ? count : Math.max(1, Math.ceil(count / 2));
            for (let i = 0; i < shotCount; i++) {
                const bullet = scene.bullets.get(scene.player.x, scene.player.y);
                if (!bullet) continue;

                const isBoomerang = weapon.baseForm === 'boomerang';
                const isFlame = weapon.baseForm === 'flame';

                let tex = pierce ? 'fx_bolt' : 'fx_spark';
                let frm = undefined;
                let scl = (isGiant ? 1.55 : 1.05) * giantBoost * (isOverdriveShot ? 1.25 : 1);
                let angVel = pierce ? 0 : 480;

                if (isBoomerang && weapon.frame !== undefined) {
                    tex = 'weapon_sprites';
                    frm = weapon.frame;
                    scl = (isGiant ? 1.65 : 1.15) * giantBoost;
                    angVel = 840;
                } else if (isFlame) {
                    tex = 'fx_flame';
                    scl = (isGiant ? 1.3 : 0.85) * giantBoost;
                    angVel = 0;
                }

                this.initBullet(bullet, {
                    texture: tex,
                    frame: frm,
                    scale: scl,
                    bodySize: Math.round((isGiant ? 26 : 18) * giantBoost),
                    damage: effectiveDamage,
                    pierce,
                    isHoming,
                    tint: isFlame ? null : effectiveTint,
                    onHitTraits: weapon.traits,
                    traitStacks: stacks,
                    bounce: traits.has('bounce'),
                    angularVelocity: angVel,
                    spiral: isSpiral,
                    bonusCritChance,
                    bonusCritMult
                });

                const spread = traits.has('chaosSpread') ? Phaser.Math.Between(-45, 45) : (i - (shotCount - 1) / 2) * 14;
                const angleDeg = baseAngle + dirOff + spread;
                const angleRad = Phaser.Math.DegToRad(angleDeg);
                if (!isBoomerang) bullet.setRotation(angleRad);
                const speed = isFlame ? 320 : 480;
                bullet.spiralBaseAngle = angleRad;
                bullet.spiralSpeed = speed;
                scene.physics.velocityFromAngle(angleDeg, speed, bullet.body.velocity);

                if (isBoomerang) {
                    scene.time.delayedCall(380, () => {
                        if (!bullet.active || !scene.player) return;
                        const ret = Phaser.Math.Angle.Between(bullet.x, bullet.y, scene.player.x, scene.player.y);
                        scene.physics.velocityFromRotation(ret, 460, bullet.body.velocity);
                    });
                }

                if (isFlame) {
                    scene.tweens.add({
                        targets: bullet,
                        scale: scl * 1.8,
                        alpha: 0.2,
                        duration: 350,
                        onComplete: () => { if (bullet.active) bullet.destroy(); }
                    });
                } else {
                    scene.time.delayedCall(1800, () => {
                        if (bullet.active) bullet.destroy();
                    });
                }
            }
        }
        scene.soundManager?.playShoot();
    }

    updateMissiles() {
        const scene = this.scene;
        scene.missiles.children.each(missile => {
            if (missile.active && missile.target && missile.target.active) {
                const angle = Phaser.Math.Angle.Between(missile.x, missile.y, missile.target.x, missile.target.y);
                missile.setRotation(angle);
                scene.physics.velocityFromRotation(angle, 300, missile.body.velocity);
            }
        });
        const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);
        if (targets.length === 0) return;

        const now = scene.time.now;
        scene.bullets.children.each(b => {
            if (!b.active) return;
            if (b.isSpiral && !b.isHoming && b.body) {
                const age = (now - (b.spiralBirth || now)) / 1000;
                const weave = Math.sin(age * 16) * 0.75;
                const curAng = (b.spiralBaseAngle || 0) + weave;
                b.setRotation(curAng);
                scene.physics.velocityFromRotation(curAng, b.spiralSpeed || 480, b.body.velocity);
            }
            if (b.isHoming && targets.length > 0) {
                let nearest = null;
                let minDist = Infinity;
                for (const t of targets) {
                    const d = Phaser.Math.Distance.Between(b.x, b.y, t.x, t.y);
                    if (d < minDist) {
                        minDist = d;
                        nearest = t;
                    }
                }
                if (nearest) {
                    const angle = Phaser.Math.Angle.Between(b.x, b.y, nearest.x, nearest.y);
                    b.setRotation(angle);
                    scene.physics.velocityFromRotation(angle, 380, b.body.velocity);
                }
            }
        });
    }
}
