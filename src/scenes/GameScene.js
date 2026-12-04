import Phaser from 'phaser';
import Boss from '../sprites/Boss.js';
import UIManager from '../ui/UIManager.js';
import WeaponSystem from '../systems/WeaponSystem.js';
import StageManager from '../systems/StageManager.js';
import UpgradeSystem from '../systems/UpgradeSystem.js';
import ProceduralWeaponGenerator from '../systems/ProceduralWeaponGenerator.js';
import SoundManager from '../utils/SoundManager.js';
import { itemMap, weaponStats, monsterStats } from '../config/gameConfig.js';

export default class GameScene extends Phaser.Scene {
    constructor() {
        super('GameScene');
    }

    preload() {
        this.load.image('game_bg', 'assets/images/background_800x600.png');
        this.load.image('bg_grass', 'assets/images/bg_grass.png');
        this.load.image('bg_beach', 'assets/images/bg_beach.png');
        this.load.image('bg_lava', 'assets/images/bg_lava.png');
        this.load.image('bg_diamond', 'assets/images/bg_diamond.png');
        this.load.image('player_image', 'assets/images/player_128x128.png');
        this.load.image('monster1_image', 'assets/images/monster1_128x128.png');
        this.load.image('monster2_image', 'assets/images/monster2_128x128.png');
        this.load.image('monster3_image', 'assets/images/monster3_128x128.png');
        this.load.image('monster4_image', 'assets/images/monster4_128x128.png');
        this.load.image('monster_beach', 'assets/images/monster_beach.png');
        this.load.image('monster_lava', 'assets/images/monster_lava.png');
        this.load.image('monster_space', 'assets/images/monster_space.png');
        this.load.image('monster_diamond', 'assets/images/monster_diamond.png');
        this.load.spritesheet('boss_sprites', 'assets/images/boss.png', { frameWidth: 528, frameHeight: 496 });

        this.load.image('bullet_effect', 'assets/images/E_gun01.png');
        this.load.image('sword_effect', 'assets/images/E_sword01.png');
        this.load.image('missile_effect', 'assets/images/E_staf01.png');
        this.load.image('boss_bullet_effect', 'assets/images/E_staf01.png');
        this.load.spritesheet('item_sprites', 'assets/images/items.png', { frameWidth: 512, frameHeight: 512 });
        this.load.spritesheet('weapon_sprites', 'assets/images/weapons.png', { frameWidth: 32, frameHeight: 32 });

        // Tiny_Dungeon_Monsters (32x32) 도트 몬스터 로드
        Object.entries(monsterStats).forEach(([key, stats]) => {
            if (stats.scale) {
                this.load.image(key, `assets/images/Tiny_Dungeon_Monsters/${key}.png`);
            }
        });

        // 파티클 및 무기 전용 도트 이펙트 텍스처 절차적 생성
        const g = this.add.graphics();
        g.fillStyle(0xffffff, 1).fillRect(0, 0, 6, 6).generateTexture('hit_particle', 6, 6);

        // 1) 관통 광탄 / 에너지 화살 (fx_bolt: 28x10)
        g.clear();
        g.fillStyle(0x66e0ff, 0.7).fillRect(0, 2, 24, 6);
        g.fillStyle(0xffffff, 1).fillRect(4, 3, 22, 4);
        g.fillStyle(0x00ffff, 1).fillRect(22, 1, 6, 8);
        g.generateTexture('fx_bolt', 28, 10);

        // 2) 도트 화염구 (fx_flame: 20x20)
        g.clear();
        g.fillStyle(0xff4400, 0.85).fillCircle(10, 10, 9);
        g.fillStyle(0xff9900, 0.95).fillCircle(10, 10, 6);
        g.fillStyle(0xffffaa, 1).fillCircle(10, 10, 3);
        g.generateTexture('fx_flame', 20, 20);

        // 3) 공전 마법 룬 구체 (fx_orb: 22x22)
        g.clear();
        g.lineStyle(2, 0x88ffff, 0.9).strokeCircle(11, 11, 9);
        g.fillStyle(0x44ccff, 0.8).fillCircle(11, 11, 6);
        g.fillStyle(0xffffff, 1).fillCircle(11, 11, 3);
        g.generateTexture('fx_orb', 22, 22);

        // 4) 분열/스파크 별탄 (fx_spark: 16x16)
        g.clear();
        g.fillStyle(0x66ffff, 0.9).fillRect(6, 0, 4, 16).fillRect(0, 6, 16, 4);
        g.fillStyle(0xffffff, 1).fillRect(5, 5, 6, 6);
        g.generateTexture('fx_spark', 16, 16);

        // 5) 넓은 초승달 검기 파동 (fx_slash_wave: 28x64)
        g.clear();
        g.lineStyle(10, 0x44ddff, 0.55);
        g.beginPath();
        g.arc(-6, 32, 28, -1.1, 1.1, false);
        g.strokePath();
        g.lineStyle(5, 0xffffff, 1);
        g.beginPath();
        g.arc(-4, 32, 26, -1.0, 1.0, false);
        g.strokePath();
        g.generateTexture('fx_slash_wave', 28, 64);

        g.destroy();
    }

    create(data) {
        this.bgImage = this.add.image(0, 0, 'bg_grass').setOrigin(0, 0).setDepth(-1);

        this.gameOver = false;
        this.score = 0;

        // Player Setup
        this.player = this.physics.add.sprite(this.cameras.main.width / 2, this.cameras.main.height / 2, 'player_image').setOrigin(0.5, 0.5);
        this.player.body.setSize(64, 64).setOffset(32, 32);
        this.player.body.setCollideWorldBounds(true);

        this.playerSpeed = 200;
        this.player.maxHealth = 100;
        this.player.health = this.player.maxHealth;
        this.player.isInvincible = false;
        this.player.isBeingKnockedBack = false;
        this.player.lastDirection = new Phaser.Math.Vector2(1, 0);

        // 도파민/전투 확장 스탯
        this.critChance = 0.12;
        this.critMultiplier = 2.0;
        this.dropRateBonus = 0;
        this.isDashing = false;
        this.dashCooldown = 1800;
        this.lastDashTime = -9999;

        // 초반 생존이 쾌적한 스타터 무기 8종 큐레이션
        const starterPool = ['gun', 'smg', 'shuriken', 'dagger', 'sword', 'bow', 'flamethrower', 'boomerang'];
        this.weaponInventory = [Phaser.Utils.Array.GetRandom(starterPool) || 'gun'];
        this.maxWeaponSlots = 2;
        this.fixedWeapon = null;

        // Groups
        this.bullets = this.physics.add.group({ defaultKey: 'bullet_effect', maxSize: 100 });
        this.missiles = this.physics.add.group({ defaultKey: 'missile_effect', maxSize: 10 });
        this.bossBullets = this.physics.add.group({ defaultKey: 'boss_bullet_effect', maxSize: 80 });
        this.itemDrops = this.physics.add.group();
        this.enemies = this.physics.add.group({ maxSize: 180 });
        this.bossGroup = this.physics.add.group();

        // Managers & Systems
        this.soundManager = new SoundManager();
        this.uiManager = new UIManager(this);
        this.weaponSystem = new WeaponSystem(this);
        this.stageManager = new StageManager(this);
        this.upgradeSystem = new UpgradeSystem(this);

        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);

        // Input (상시 자동공격 + 이동/대시/무기합체)
        this.keys = this.input.keyboard.addKeys('W,A,S,D');
        this.input.keyboard.on('keydown-F', () => this.fuseWeapons());
        this.input.keyboard.on('keydown-SPACE', () => this.performDash());

        // Collisions
        this.physics.add.overlap(this.bullets, this.enemies, (projectile, enemy) => {
            this.handleBulletHit(projectile, enemy);
        });
        this.physics.add.overlap(this.bullets, this.bossGroup, (projectile, boss) => {
            this.handleBulletHit(projectile, boss);
        });
        this.physics.add.collider(this.missiles, this.enemies, (projectile, enemy) => {
            this.handleDamage(enemy, weaponStats.magic.damage);
            projectile.destroy();
        });
        this.physics.add.overlap(this.missiles, this.bossGroup, (projectile, boss) => {
            this.handleDamage(boss, weaponStats.magic.damage);
            projectile.destroy();
        });
        this.physics.add.collider(this.player, this.enemies, this.handlePlayerEnemyCollision, () => !this.player.isInvincible, this);
        this.physics.add.overlap(this.player, this.bossGroup, this.handlePlayerEnemyCollision, () => !this.player.isInvincible, this);
        this.physics.add.collider(this.player, this.bossBullets, (player, bullet) => {
            bullet.destroy();
            if (!this.player.isInvincible) this.handlePlayerDamage(10);
        });
        this.physics.add.overlap(this.player, this.itemDrops, this.handlePlayerPickupItem, null, this);

        // Start Stage
        const startStageFromData = data?.startStage;
        const urlStage = new URLSearchParams(window.location.search).get('stage');
        const targetStage = startStageFromData || urlStage;

        if (targetStage === 'boss') {
            this.stageManager.startBossStage();
        } else if (targetStage && !isNaN(parseInt(targetStage, 10))) {
            this.stageManager.startStage(parseInt(targetStage, 10));
        } else {
            this.stageManager.startStage(1);
        }
    }

    spawnHitParticles(x, y, tint = 0xffcc00, quantity = 6) {
        const particles = this.add.particles(x, y, 'hit_particle', {
            speed: { min: 40, max: 140 },
            scale: { start: 1, end: 0 },
            lifespan: 220,
            quantity,
            tint
        }).setDepth(7);
        this.time.delayedCall(260, () => particles.destroy());
    }

    showCenterToast(message, color = '#ffd700') {
        const cam = this.cameras.main;
        const toast = this.add.text(cam.width / 2, 130, message, {
            fontSize: '20px',
            fontFamily: 'Arial, sans-serif',
            fontStyle: 'bold',
            color,
            backgroundColor: '#111111cc',
            padding: { x: 14, y: 6 },
            stroke: '#000000',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(30);

        this.tweens.add({
            targets: toast,
            y: 95,
            alpha: 0,
            duration: 1800,
            ease: 'Power2',
            onComplete: () => toast.destroy()
        });
    }

    spawnDamageText(x, y, amount, isCrit = false, tagColor = null) {
        const display = Math.max(1, Math.round(amount));
        const isHeavy = !isCrit && display >= 60;
        const label = isCrit ? `CRIT! ${display}` : `${display}`;

        const fontSize = isCrit ? '26px' : (isHeavy ? '21px' : '17px');
        const color = isCrit ? '#ffe600' : (tagColor || (isHeavy ? '#ff9933' : '#ffffff'));
        const stroke = isCrit ? '#990000' : '#000000';

        const offsetX = Phaser.Math.Between(-16, 16);
        const txt = this.add.text(x + offsetX, y - 16, label, {
            fontSize,
            fontFamily: 'Arial, sans-serif',
            fontStyle: 'bold',
            color,
            stroke,
            strokeThickness: isCrit ? 6 : 4
        }).setOrigin(0.5).setScale(0.45).setDepth(24);

        // 탄성 팝핑 + 살짝 포물선 튕김 연출
        const driftX = Phaser.Math.Between(-22, 22);
        this.tweens.add({
            targets: txt,
            scale: isCrit ? 1.3 : 1.12,
            y: y - (isCrit ? 44 : 32),
            x: x + offsetX + driftX * 0.5,
            duration: 140,
            ease: 'Back.easeOut',
            onComplete: () => {
                if (!txt.active) return;
                this.tweens.add({
                    targets: txt,
                    scale: 0.92,
                    y: txt.y - (isCrit ? 28 : 18),
                    x: txt.x + driftX * 0.5,
                    alpha: 0,
                    duration: isCrit ? 650 : 480,
                    ease: 'Cubic.easeOut',
                    onComplete: () => txt.destroy()
                });
            }
        });
    }

    spawnJackpotWeaponBurst(x, y, count = 3, includePotion = false) {
        const currentStage = typeof this.stageManager?.currentStage === 'number' ? this.stageManager.currentStage : 99;
        const weaponKeys = Object.keys(itemMap).filter(
            k => itemMap[k].type === 'weapon' && (itemMap[k].minStage || 1) <= currentStage
        );
        const cam = this.cameras.main;

        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + Phaser.Math.FloatBetween(-0.25, 0.25);
            const dx = Phaser.Math.Clamp(x + Math.cos(angle) * 48, 40, cam.width - 40);
            const dy = Phaser.Math.Clamp(y + Math.sin(angle) * 48, 60, cam.height - 80);
            this.dropItem(dx, dy, Phaser.Utils.Array.GetRandom(weaponKeys));
        }
        if (includePotion) {
            this.dropItem(
                Phaser.Math.Clamp(x, 40, cam.width - 40),
                Phaser.Math.Clamp(y, 60, cam.height - 80),
                'potion'
            );
        }
    }

    performDash() {
        if (this.gameOver || this.upgradeSystem?.isChoosing || this.isFusing || this.isDashing || !this.player) return;
        const now = this.time.now;
        if (now - this.lastDashTime < this.dashCooldown) return;

        this.lastDashTime = now;
        this.isDashing = true;
        this.player.isInvincible = true;
        this.soundManager?.playDash();

        const dir = this.player.lastDirection.clone().normalize();
        if (dir.lengthSq() === 0) dir.set(1, 0);
        this.player.body.setVelocity(dir.x * this.playerSpeed * 2.8, dir.y * this.playerSpeed * 2.8);

        // 대시 잔상 3개
        for (let i = 0; i < 3; i++) {
            this.time.delayedCall(i * 45, () => {
                if (!this.player?.active) return;
                const ghost = this.add.image(this.player.x, this.player.y, 'player_image')
                    .setFlipX(this.player.flipX)
                    .setTint(0x66eeff)
                    .setAlpha(0.55)
                    .setDepth(this.player.depth - 1);
                this.tweens.add({
                    targets: ghost,
                    alpha: 0,
                    duration: 220,
                    onComplete: () => ghost.destroy()
                });
            });
        }

        this.time.delayedCall(180, () => {
            this.isDashing = false;
            if (this.player?.active) {
                this.player.isInvincible = false;
            }
        });
    }

    getAimTarget() {
        const targets = [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].filter(t => t.active);
        if (targets.length === 0) return null;

        let nearest = null;
        let minDist = Infinity;
        for (const t of targets) {
            const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, t.x, t.y);
            if (d < minDist) {
                minDist = d;
                nearest = t;
            }
        }
        return nearest ? { worldX: nearest.x, worldY: nearest.y } : null;
    }

    handleDamage(entity, damage, tagColor = null) {
        if (!entity || !entity.active) return;

        const isBossEntity = entity instanceof Boss;
        if (isBossEntity && entity.isPhaseTransitioning) return;

        const isCrit = Math.random() < (this.critChance || 0.12);
        const baseDamage = damage * (this.upgradeSystem?.damageMultiplier ?? 1);
        const rawDamage = isCrit ? baseDamage * (this.critMultiplier || 2.0) : baseDamage;

        let appliedDamage = rawDamage;
        if (isBossEntity && typeof entity.applyBossDamage === 'function') {
            appliedDamage = entity.applyBossDamage(rawDamage);
            if (appliedDamage <= 0) return;
        } else {
            entity.hp -= appliedDamage;
        }

        if (isCrit) {
            this.soundManager.playCrit();
            this.cameras.main.shake(60, 0.004);
        } else {
            this.soundManager.playHit();
        }

        const now = this.time.now;
        if (isBossEntity) {
            // 보스 본체 시인성 확보: 파티클 90ms 쓰로틀링 + 외곽 분산, 일반 데미지 텍스트 65ms 쓰로틀링 + 상단 분산
            if (now - (entity._lastHitParticleTime || 0) >= 90) {
                entity._lastHitParticleTime = now;
                const ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
                const r = Phaser.Math.Between(35, 65);
                this.spawnHitParticles(
                    entity.x + Math.cos(ang) * r,
                    entity.y + Math.sin(ang) * r,
                    isCrit ? 0xffee00 : 0xff6666,
                    4
                );
            }
            if (isCrit || now - (entity._lastDmgTextTime || 0) >= 65) {
                entity._lastDmgTextTime = now;
                this.spawnDamageText(
                    entity.x + Phaser.Math.Between(-35, 35),
                    entity.y - 55,
                    appliedDamage,
                    isCrit,
                    tagColor
                );
            }
        } else {
            this.spawnHitParticles(entity.x, entity.y, isCrit ? 0xffee00 : 0xffcc00, 6);
            this.spawnDamageText(entity.x, entity.y, appliedDamage, isCrit, tagColor);
        }

        entity.setTint(0xff0000);
        this.time.delayedCall(100, () => {
            if (entity.active) {
                if (entity.isGoldenMimic) entity.setTint(0xffd700);
                else if (entity.customTint) entity.setTint(entity.customTint);
                else entity.clearTint();
            }
        });

        if (isBossEntity) {
            this.uiManager.updateBossHealthBar(entity);
        } else {
            entity.updateHpBar?.();
        }

        if (entity.hp <= 0) {
            const isBoss = entity instanceof Boss;
            const gainedScore = isBoss
                ? (entity.scoreValue || 1000)
                : Math.max(2, Math.round((entity.scoreValue || 10) * 0.25));
            this.score += gainedScore;
            this.uiManager.updateScore(this.score);
            this.uiManager.updateLevel(this.upgradeSystem.level, this.score, this.upgradeSystem.nextLevelScore);

            if (isBoss) {
                const bx = entity.x;
                const by = entity.y;
                entity.die();
                this.stageManager.onBossKilled(bx, by);
            } else {
                if (entity.isGoldenMimic) {
                    this.soundManager.playJackpot();
                    this.cameras.main.shake(180, 0.01);
                    this.spawnJackpotWeaponBurst(entity.x, entity.y, 3, false);
                    this.showCenterToast('★ 황금 미믹 격파! 무기 3개 잭팟! ★', '#ffd700');
                } else {
                    const dropChance = 9 + (this.dropRateBonus || 0);
                    const dropRoll = Phaser.Math.Between(1, 100);
                    if (dropRoll <= dropChance) {
                        const currentStage = typeof this.stageManager?.currentStage === 'number' ? this.stageManager.currentStage : 99;
                        const dropKeys = Object.keys(itemMap).filter(k => (itemMap[k].minStage || 1) <= currentStage);
                        this.dropItem(entity.x, entity.y, Phaser.Utils.Array.GetRandom(dropKeys));
                    }
                }
                entity.destroy();
                this.stageManager.onEnemyKilled();
                this.upgradeSystem.checkLevelUp(this.score);
            }
        }
    }

    dropItem(x, y, itemKey) {
        const itemData = itemMap[itemKey];
        if (!itemData) return;

        const auraColor = itemData.type === 'heal' ? 0x00ff88 : (itemData.tint && itemData.tint !== 0xffffff ? itemData.tint : 0xffd700);
        const aura = this.add.circle(x, y, 22, auraColor, 0.35).setDepth(1);

        const dropScale = itemData.sheet === 'weapon_sprites' ? 1.2 : 0.085;
        const drop = this.itemDrops.create(x, y, itemData.sheet || 'item_sprites', itemData.frame)
            .setScale(dropScale)
            .setTint(itemData.tint ?? 0xffffff)
            .setDepth(2);
        drop.itemKey = itemKey;
        drop.aura = aura;

        this.tweens.add({
            targets: [drop, aura],
            y: y - 6,
            duration: 600,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });

        drop.once('destroy', () => {
            if (aura && aura.active) aura.destroy();
        });

        this.time.delayedCall(60000, () => {
            if (drop.active) drop.destroy();
        });
    }

    clearItemDrops() {
        this.itemDrops.clear(true, true);
    }

    expandWeaponSlot() {
        if (this.maxWeaponSlots < 6) {
            this.maxWeaponSlots++;
            this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
        }
    }

    discardWeaponAt(index) {
        if (this.weaponInventory.length <= 1) return; // 최소 1개 유지 (2개 이상부터 버리기 가능)
        this.weaponInventory.splice(index, 1);
        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
    }

    handleBulletHit(projectile, target) {
        if (!projectile?.active || !target?.active) return;

        if (projectile.pierce) {
            if (!projectile.hitCooldowns) projectile.hitCooldowns = new Map();
            const now = this.time.now;
            const lastHit = projectile.hitCooldowns.get(target) ?? 0;
            if (now - lastHit < 180) return;
            projectile.hitCooldowns.set(target, now);
        }

        this.handleDamage(target, projectile.customDamage ?? weaponStats.gun.damage);
        this.triggerOnHitTraits(projectile, target);
        if (!projectile.pierce && projectile.active) {
            projectile.destroy();
        }
    }

    triggerOnHitTraits(projectile, hitTarget) {
        const traits = projectile.onHitTraits;
        if (!traits || traits.length === 0 || !hitTarget) return;

        const stacks = projectile.traitStacks || {};
        const allTargets = [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].filter(t => t.active);

        if (traits.includes('explodeOnHit')) {
            const isSuper = (stacks.explodeOnHit || 1) >= 2;
            const radius = isSuper ? 130 : 70;
            const dmg = isSuper ? 28 : 12;
            const isBossTarget = hitTarget instanceof Boss;
            const now = this.time.now;

            if (now - (hitTarget._lastExplosionFxTime || 0) >= (isBossTarget ? 140 : 60)) {
                hitTarget._lastExplosionFxTime = now;
                this.weaponSystem?.spawnExplosionFx(
                    hitTarget.x,
                    hitTarget.y,
                    radius,
                    isSuper ? 0xff2200 : 0xff5500,
                    { isBossTarget }
                );
                if (isSuper) this.cameras.main.shake(60, 0.004);
            }

            for (const e of allTargets) {
                if (e !== hitTarget && Phaser.Math.Distance.Between(hitTarget.x, hitTarget.y, e.x, e.y) <= radius) {
                    this.handleDamage(e, dmg, '#ff6644');
                }
            }
        }
        if (traits.includes('chainLightning')) {
            const isSuper = (stacks.chainLightning || 1) >= 2;
            const maxChains = isSuper ? 3 : 1;
            const chainTargets = allTargets
                .filter(e => e !== hitTarget && Phaser.Math.Distance.Between(hitTarget.x, hitTarget.y, e.x, e.y) <= (isSuper ? 220 : 160))
                .slice(0, maxChains);
            for (const other of chainTargets) {
                this.weaponSystem?.drawZigzagLightning(hitTarget.x, hitTarget.y, other.x, other.y, isSuper ? 0xffee44 : 0x00ffff);
                this.handleDamage(other, isSuper ? 22 : 12, '#66eeff');
            }
        }
        if (traits.includes('splitOnHit')) {
            const isSuper = (stacks.splitOnHit || 1) >= 2;
            const baseAngle = projectile.rotation ?? Phaser.Math.FloatBetween(0, Math.PI * 2);
            const splitAngles = isSuper
                ? [baseAngle + 0.45, baseAngle - 0.45, baseAngle + 1.15, baseAngle - 1.15]
                : [baseAngle + 0.55, baseAngle - 0.55];
            const splitDmg = Math.max(6, Math.round((projectile.customDamage ?? 14) * (isSuper ? 0.65 : 0.5)));
            for (const ang of splitAngles) {
                const sub = this.bullets.get(hitTarget.x, hitTarget.y);
                if (!sub) continue;
                this.weaponSystem.initBullet(sub, {
                    texture: 'fx_spark',
                    scale: isSuper ? 1.1 : 0.95,
                    bodySize: 14,
                    damage: splitDmg,
                    pierce: false,
                    tint: isSuper ? 0xffdd55 : 0x66ffff,
                    onHitTraits: null,
                    angularVelocity: 540
                });
                sub.setRotation(ang);
                this.physics.velocityFromRotation(ang, 440, sub.body.velocity);
                this.time.delayedCall(750, () => { if (sub.active) sub.destroy(); });
            }
        }
        if (traits.includes('chill') && hitTarget.active && typeof hitTarget.moveSpeed === 'number') {
            const isSuper = (stacks.chill || 1) >= 2;
            if (!hitTarget._baseMoveSpeed) hitTarget._baseMoveSpeed = hitTarget.moveSpeed;
            hitTarget.moveSpeed = Math.max(15, hitTarget._baseMoveSpeed * (isSuper ? 0.35 : 0.55));
            hitTarget.setTint(0x66ccff);
            if (hitTarget._chillTimer) hitTarget._chillTimer.remove();
            hitTarget._chillTimer = this.time.delayedCall(isSuper ? 2400 : 1500, () => {
                if (hitTarget.active) {
                    hitTarget.moveSpeed = hitTarget._baseMoveSpeed;
                    if (hitTarget.isGoldenMimic) hitTarget.setTint(0xffd700);
                    else hitTarget.clearTint();
                }
                hitTarget._chillTimer = null;
            });
        }
    }

    fuseWeapons() {
        if (this.gameOver || this.upgradeSystem.isChoosing || this.isFusing) return;
        const minRequired = this.fixedWeapon ? 1 : 2;
        if (this.weaponInventory.length < minRequired) return;

        this.isFusing = true;
        this.physics.pause();

        const ingredients = [...this.weaponInventory];
        this.weaponInventory = [];
        const customWeapon = this.fixedWeapon
            ? ProceduralWeaponGenerator.attach(this.fixedWeapon, ingredients)
            : ProceduralWeaponGenerator.generate(ingredients);
        this.fixedWeapon = customWeapon;
        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);

        const cam = this.cameras.main;
        const overlay = this.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.78).setDepth(25);
        const box = this.add.rectangle(cam.width / 2, cam.height / 2, 520, 290, 0x1a1a2e, 0.96)
            .setStrokeStyle(4, customWeapon.isOverclock ? 0xffd700 : 0x66ccff)
            .setDepth(26);
        const header = this.add.text(cam.width / 2, cam.height / 2 - 108, '무기 조합 가챠 중...', {
            fontSize: '20px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(27);
        const iconPreview = this.add.sprite(cam.width / 2, cam.height / 2 - 52, 'weapon_sprites', customWeapon.frame ?? 0)
            .setScale(1.8)
            .setVisible(false)
            .setDepth(27);
        const slotText = this.add.text(cam.width / 2, cam.height / 2 + 8, '???', {
            fontSize: '22px',
            fill: '#ffffff',
            fontStyle: 'bold',
            align: 'center',
            wordWrap: { width: 470 }
        }).setOrigin(0.5).setDepth(27);
        const statText = this.add.text(cam.width / 2, cam.height / 2 + 54, '', {
            fontSize: '14px',
            fill: '#93c5fd',
            align: 'center'
        }).setOrigin(0.5).setDepth(27);
        const traitText = this.add.text(cam.width / 2, cam.height / 2 + 95, '', {
            fontSize: '14px',
            fill: '#00ff88',
            align: 'center',
            wordWrap: { width: 470 }
        }).setOrigin(0.5).setDepth(27);

        const fakeNames = ['폭발하는 권총', '유도 대검', '수상한 마법봉', '거대한 산탄총', '번개 부메랑', '혼돈의 폭탄'];
        let step = 0;
        const totalSteps = 12;

        this.time.addEvent({
            delay: 85,
            repeat: totalSteps - 1,
            callback: () => {
                step++;
                this.soundManager.playGachaTick();
                slotText.setText(Phaser.Utils.Array.GetRandom(fakeNames));
                slotText.setColor(Phaser.Display.Color.RandomRGB(150, 255).rgba);

                if (step >= totalSteps) {
                    if (customWeapon.isOverclock || customWeapon.hiddenRecipe) {
                        this.soundManager.playJackpot();
                        this.cameras.main.shake(180, 0.009);
                    } else {
                        this.soundManager.playFanfare();
                    }

                    const banner = customWeapon.hiddenRecipe
                        ? `★ 히든 레시피 발동! [${customWeapon.tier}등급] ★`
                        : (customWeapon.isOverclock
                            ? `★ OVERCLOCK 대성공! [${customWeapon.tier}등급] ★`
                            : `★ ${ingredients.length}개 무기 합체 성공! [${customWeapon.tier}등급] ★`);

                    header.setText(banner);
                    header.setColor(customWeapon.tierColor || '#ffd700');
                    iconPreview.setTint(customWeapon.tint ?? 0xffffff).setVisible(true);
                    slotText.setText(customWeapon.label);
                    slotText.setColor(customWeapon.tierColor || '#ffd700');
                    statText.setText(`공격력: ${customWeapon.damage}  |  쿨타임: ${customWeapon.cooldown}ms  |  형태: ${customWeapon.baseForm.toUpperCase()}`);
                    traitText.setText(`[특성: ${customWeapon.traitLabels.join(' · ')}]\n클릭하여 전투 재개`);

                    overlay.setInteractive({ useHandCursor: true }).once('pointerdown', () => {
                        [overlay, box, header, iconPreview, slotText, statText, traitText].forEach(o => o.destroy());
                        this.isFusing = false;
                        this.physics.resume();
                    });
                }
            }
        });
    }

    handlePlayerPickupItem(player, drop) {
        const itemData = itemMap[drop.itemKey];
        if (!itemData) return;

        this.soundManager.playPickup();
        if (itemData.type === 'weapon') {
            if (this.weaponInventory.length < this.maxWeaponSlots) {
                this.weaponInventory.push(drop.itemKey);
            } else {
                this.weaponInventory[this.weaponInventory.length - 1] = drop.itemKey;
            }
            this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
            const label = weaponStats[drop.itemKey]?.label || drop.itemKey;
            const pickupText = this.add.text(player.x, player.y - 38, `${label} 습득!`, {
                fontSize: '15px',
                fontFamily: 'Arial, sans-serif',
                fontStyle: 'bold',
                color: '#ffe066',
                stroke: '#000000',
                strokeThickness: 4
            }).setOrigin(0.5).setDepth(20);
            this.tweens.add({
                targets: pickupText,
                y: player.y - 72,
                alpha: 0,
                duration: 950,
                ease: 'Power2',
                onComplete: () => pickupText.destroy()
            });
        } else if (itemData.type === 'heal') {
            player.health = Math.min(player.maxHealth, player.health + 20);
            this.uiManager.updateHealthBar(player.health, player.maxHealth);
        }
        drop.destroy();
    }

    handlePlayerEnemyCollision(player, enemy) {
        if (player.isInvincible || this.gameOver) return;

        this.handlePlayerDamage(10);
        player.isBeingKnockedBack = true;
        const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, player.x, player.y);
        this.physics.velocityFromRotation(angle, 250, player.body.velocity);

        this.time.delayedCall(200, () => {
            if (player.active) player.isBeingKnockedBack = false;
        });
    }

    handlePlayerDamage(damage) {
        this.player.health = Math.max(0, this.player.health - damage);
        this.uiManager.updateHealthBar(this.player.health, this.player.maxHealth);
        this.soundManager.playPlayerHit();

        this.player.isInvincible = true;
        this.player.setAlpha(0.5);
        this.time.delayedCall(1000, () => {
            if (this.player.active) {
                this.player.isInvincible = false;
                this.player.setAlpha(1);
            }
        });

        if (this.player.health <= 0) {
            this.endGame('lose');
        }
    }

    endGame(result = 'lose') {
        if (this.gameOver) return;
        this.gameOver = true;
        this.stageManager.clearTimers();
        this.physics.pause();

        const cam = this.cameras.main;
        const title = result === 'win' ? 'VICTORY!' : 'GAME OVER';
        const color = result === 'win' ? '#00ff88' : '#ff4444';

        this.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.6).setDepth(10);
        this.add.text(cam.width / 2, cam.height / 2 - 60, title, { fontSize: '48px', fill: color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(11);
        this.add.text(cam.width / 2, cam.height / 2, `Final Score: ${this.score}`, { fontSize: '24px', fill: '#fff' }).setOrigin(0.5).setDepth(11);

        const restartBtn = this.add.text(cam.width / 2, cam.height / 2 + 60, 'Click to Restart', {
            fontSize: '22px',
            fill: '#ffff00',
            backgroundColor: '#333',
            padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(11).setInteractive({ useHandCursor: true });

        restartBtn.on('pointerdown', () => this.scene.restart());
    }

    update(time, delta) {
        if (this.gameOver) return;

        // Player Movement (대시 중에는 대시 속도 유지)
        if (!this.player.isBeingKnockedBack && !this.isDashing) {
            let vx = 0;
            let vy = 0;
            if (this.keys.A.isDown) vx -= 1;
            if (this.keys.D.isDown) vx += 1;
            if (this.keys.W.isDown) vy -= 1;
            if (this.keys.S.isDown) vy += 1;

            if (vx !== 0 || vy !== 0) {
                const vec = new Phaser.Math.Vector2(vx, vy).normalize();
                this.player.lastDirection.copy(vec);
                this.player.body.setVelocity(vec.x * this.playerSpeed, vec.y * this.playerSpeed);
                this.player.flipX = vx < 0;
            } else {
                this.player.body.setVelocity(0, 0);
            }
        }

        // 상시 자동 사격 & 가장 가까운 적 오토에임 (적이 존재할 때만 발사)
        if (!this.upgradeSystem?.isChoosing && !this.isFusing) {
            const aimTarget = this.getAimTarget();
            if (aimTarget) {
                this.weaponSystem.performAttack(aimTarget);
            }
        }

        // 대시 쿨타임 & 실시간 스탯 HUD 갱신
        const dashRemain = Math.max(0, this.dashCooldown - (time - this.lastDashTime));
        this.uiManager?.updateActionStatus(dashRemain);
        this.uiManager?.updateStats(this.upgradeSystem?.damageMultiplier ?? 1, this.critChance, this.playerSpeed);

        // Update Entities & Missiles
        this.weaponSystem.updateMissiles();
        this.enemies.children.each(enemy => enemy.active && enemy.update(time, delta));
        this.bossGroup.children.each(boss => boss.active && boss.update(time, delta));
    }
}
