import Phaser from 'phaser';
import { weaponStats } from '../config/gameConfig.js';

/**
 * 플레이어의 무기 공격(총, 마법 지팡이, 검)을 처리하는 시스템
 */
export default class WeaponSystem {
    constructor(scene) {
        this.scene = scene;
        this.lastAttackTime = 0;
    }

    performAttack(pointer) {
        const scene = this.scene;
        if (scene.gameOver || scene.upgradeSystem?.isChoosing) return;

        const now = scene.time.now;
        const weapon = scene.fixedWeapon || scene.weaponInventory[0] || 'gun';
        const isProc = typeof weapon === 'object' && weapon.isProcedural;
        const baseCooldown = isProc ? weapon.cooldown : (weaponStats[weapon]?.cooldown ?? 300);
        const cooldown = baseCooldown * (scene.upgradeSystem?.cooldownMultiplier ?? 1);
        if (now - this.lastAttackTime < cooldown) return;
        this.lastAttackTime = now;

        if (isProc) {
            this.performProceduralAttack(pointer, weapon);
            return;
        }

        if (weapon === 'gun') {
            this.fireBullet(pointer);
            scene.soundManager?.playShoot();
        } else if (weapon === 'magic') {
            this.fireHomingMissile();
            scene.soundManager?.playMagic();
        } else if (weapon === 'sword') {
            this.swingSword(pointer);
            scene.soundManager?.playSword();
        } else if (weapon === 'shotgun') {
            this.fireSpreadBullets(pointer, 5, 10, weaponStats.shotgun.damage);
            scene.soundManager?.playShoot();
        } else if (weapon === 'smg') {
            this.fireBullet(pointer, 600, weaponStats.smg.damage);
            scene.soundManager?.playShoot();
        } else if (weapon === 'sniper') {
            this.fireBullet(pointer, 900, weaponStats.sniper.damage, true);
            scene.soundManager?.playShoot();
        } else if (weapon === 'boomerang') {
            this.fireBoomerang(pointer);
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
        }
    }

    fireSpreadBullets(pointer, count = 3, spreadDeg = 15, damage = 1, pierce = false) {
        const scene = this.scene;
        const baseAngle = Phaser.Math.RadToDeg(
            Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY)
        );
        const startOffset = -((count - 1) * spreadDeg) / 2;

        for (let i = 0; i < count; i++) {
            const bullet = scene.bullets.get(scene.player.x, scene.player.y);
            if (!bullet) continue;
            bullet.setActive(true).setVisible(true).setScale(0.125).clearTint();
            bullet.body.setSize(16, 16);
            bullet.customDamage = damage;
            bullet.pierce = pierce;
            if (pierce) bullet.setTint(0xff4444);
            const angleDeg = baseAngle + startOffset + i * spreadDeg;
            bullet.setRotation(Phaser.Math.DegToRad(angleDeg));
            scene.physics.velocityFromAngle(angleDeg, pierce ? 750 : 520, bullet.body.velocity);
            scene.time.delayedCall(2000, () => {
                if (bullet.active) bullet.destroy();
            });
        }
    }

    fireBoomerang(pointer) {
        const scene = this.scene;
        const proj = scene.bullets.get(scene.player.x, scene.player.y);
        if (!proj) return;

        proj.setActive(true).setVisible(true).setScale(0.18).setTint(0x66ff66);
        proj.body.setSize(20, 20);
        proj.customDamage = weaponStats.boomerang.damage;
        proj.pierce = true;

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

        flame.setActive(true).setVisible(true).setScale(0.2).setTint(0xff6600);
        flame.body.setSize(22, 22);
        flame.customDamage = weaponStats.flamethrower.damage;
        flame.pierce = true;

        const baseAngle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        const jitter = Phaser.Math.FloatBetween(-0.2, 0.2);
        scene.physics.velocityFromRotation(baseAngle + jitter, 320, flame.body.velocity);

        scene.time.delayedCall(300, () => {
            if (flame.active) flame.destroy();
        });
    }

    castLightning() {
        const scene = this.scene;
        const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()]
            .filter(t => t.active && Phaser.Math.Distance.Between(scene.player.x, scene.player.y, t.x, t.y) <= 280)
            .slice(0, 3);

        if (targets.length === 0) return;

        const g = scene.add.graphics().lineStyle(3, 0xffff00, 1);
        for (const target of targets) {
            g.lineBetween(scene.player.x, scene.player.y, target.x, target.y);
            scene.handleDamage(target, weaponStats.lightning.damage);
        }
        scene.time.delayedCall(120, () => g.destroy());
    }

    throwBomb(pointer) {
        const scene = this.scene;
        const bomb = scene.add.circle(scene.player.x, scene.player.y, 10, 0xaa44ff);
        scene.physics.add.existing(bomb);
        const angle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        scene.physics.velocityFromRotation(angle, 300, bomb.body.velocity);

        scene.time.delayedCall(700, () => {
            if (!bomb.active) return;
            const bx = bomb.x;
            const by = bomb.y;
            bomb.destroy();

            const blast = scene.add.circle(bx, by, 110, 0xff5500, 0.45);
            scene.time.delayedCall(150, () => blast.destroy());
            scene.spawnHitParticles(bx, by, 0xff5500);

            const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);
            for (const target of targets) {
                if (Phaser.Math.Distance.Between(bx, by, target.x, target.y) <= 110) {
                    scene.handleDamage(target, weaponStats.bomb.damage);
                }
            }
        });
    }

    fireBullet(pointer, speed = 500, damage = null, pierce = false) {
        const scene = this.scene;
        const bullet = scene.bullets.get(scene.player.x, scene.player.y);
        if (!bullet) return;

        bullet.setActive(true).setVisible(true).clearTint();
        bullet.setScale(0.125);
        bullet.body.setSize(16, 16);
        bullet.customDamage = damage ?? weaponStats.gun.damage;
        bullet.pierce = pierce;
        if (pierce) bullet.setTint(0xff4444);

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
        missile.setScale(0.125);
        missile.body.setSize(16, 16);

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

    swingSword(pointer, customDamage = null, hitRadius = 80) {
        const scene = this.scene;
        const angle = Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY);
        const swordDistance = 50;
        const swordX = scene.player.x + Math.cos(angle) * swordDistance;
        const swordY = scene.player.y + Math.sin(angle) * swordDistance;

        const swordSlash = scene.add.sprite(swordX, swordY, 'sword_effect').setScale(0.25).setRotation(angle);
        scene.time.delayedCall(150, () => swordSlash.destroy());

        const swordDamage = customDamage ?? weaponStats.sword.damage;
        const targets = [...scene.enemies.getChildren(), ...scene.bossGroup.getChildren()].filter(t => t.active);

        for (const target of targets) {
            const dist = Phaser.Math.Distance.Between(swordX, swordY, target.x, target.y);
            if (dist <= hitRadius) {
                scene.handleDamage(target, swordDamage);
            }
        }
    }

    performProceduralAttack(pointer, weapon) {
        const scene = this.scene;
        const traits = new Set(weapon.traits || []);
        const count = traits.has('chaosSpread') ? Phaser.Math.Between(3, 6) : (weapon.baseForm === 'spread' ? 4 : 1);
        const isGiant = traits.has('giant');
        const scale = isGiant ? 0.24 : 0.14;
        const pierce = traits.has('pierce');
        const isHoming = traits.has('homing');

        if (weapon.baseForm === 'lightning') {
            this.castLightning(weapon.damage, weapon.tint);
            scene.soundManager?.playMagic();
            return;
        }

        if (weapon.baseForm === 'sword') {
            this.swingSword(pointer, weapon.damage, isGiant ? 130 : 85);
            scene.soundManager?.playSword();
            if (!traits.has('chaosSpread')) return;
        }

        if (weapon.baseForm === 'bomb') {
            this.throwBomb(pointer, weapon.damage, isGiant ? 160 : 110);
            scene.soundManager?.playShoot();
            return;
        }

        const baseAngle = Phaser.Math.RadToDeg(
            Phaser.Math.Angle.Between(scene.player.x, scene.player.y, pointer.worldX, pointer.worldY)
        );

        for (let i = 0; i < count; i++) {
            const bullet = scene.bullets.get(scene.player.x, scene.player.y);
            if (!bullet) continue;

            bullet.setActive(true).setVisible(true).setScale(scale).setTint(weapon.tint);
            bullet.body.setSize(18, 18);
            bullet.customDamage = weapon.damage;
            bullet.pierce = pierce;
            bullet.isHoming = isHoming;
            bullet.onHitTraits = weapon.traits;

            const spread = traits.has('chaosSpread') ? Phaser.Math.Between(-45, 45) : (i - (count - 1) / 2) * 14;
            const angleDeg = baseAngle + spread;
            bullet.setRotation(Phaser.Math.DegToRad(angleDeg));
            const speed = weapon.baseForm === 'flame' ? 320 : 480;
            scene.physics.velocityFromAngle(angleDeg, speed, bullet.body.velocity);

            if (weapon.baseForm === 'boomerang') {
                scene.time.delayedCall(380, () => {
                    if (!bullet.active || !scene.player) return;
                    const ret = Phaser.Math.Angle.Between(bullet.x, bullet.y, scene.player.x, scene.player.y);
                    scene.physics.velocityFromRotation(ret, 460, bullet.body.velocity);
                });
            }

            scene.time.delayedCall(weapon.baseForm === 'flame' ? 350 : 1800, () => {
                if (bullet.active) bullet.destroy();
            });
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
        scene.bullets.children.each(b => {
            if (b.active && b.isHoming && targets.length > 0) {
                const nearest = targets[0];
                const angle = Phaser.Math.Angle.Between(b.x, b.y, nearest.x, nearest.y);
                b.setRotation(angle);
                scene.physics.velocityFromRotation(angle, 380, b.body.velocity);
            }
        });
    }
}
