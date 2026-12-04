import Phaser from 'phaser';
import Boss from '../sprites/Boss.js';
import UIManager from '../ui/UIManager.js';
import WeaponSystem from '../systems/WeaponSystem.js';
import StageManager from '../systems/StageManager.js';
import UpgradeSystem from '../systems/UpgradeSystem.js';
import ProceduralWeaponGenerator from '../systems/ProceduralWeaponGenerator.js';
import FieldObjectManager from '../systems/FieldObjectManager.js';
import { saveManager } from '../systems/SaveManager.js';
import SoundManager from '../utils/SoundManager.js';
import { itemMap, weaponStats, monsterStats } from '../config/gameConfig.js';
import { rollDropRarity, getRarityInfo } from '../config/weaponTraits.js';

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
        this.worldWidth = 3200;
        this.worldHeight = 3200;
        this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
        this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);

        this.bgImage = this.add.tileSprite(0, 0, this.worldWidth, this.worldHeight, 'bg_grass').setOrigin(0, 0).setDepth(-1);

        this.gameOver = false;
        this.score = 0;

        // Player Setup (월드 중앙 스폰 + 카메라 부드러운 추적)
        this.player = this.physics.add.sprite(this.worldWidth / 2, this.worldHeight / 2, 'player_image').setOrigin(0.5, 0.5);
        this.player.body.setSize(64, 64).setOffset(32, 32);
        this.player.body.setCollideWorldBounds(true);
        this.cameras.main.startFollow(this.player, true, 0.12, 0.12);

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
        this.gold = 0;
        this.goldMult = 1.0;
        this.relics = [];
        this.isEndlessMode = false;
        this.isModalOpen = false;
        this._runRecorded = false;
        this.activeAcidZones = 0;
        this.activeBlackholes = 0;
        this.activeOrbitBlades = 0;
        this._lastAcidZoneTime = 0;
        this._lastBlackholeTime = 0;

        // 초반 생존이 쾌적한 스타터 무기 8종 큐레이션 + 로비 창고 장착 무기 출격 지원
        const starterPool = ['gun', 'smg', 'shuriken', 'dagger', 'sword', 'bow', 'flamethrower', 'boomerang'];
        this.weaponInventory = [{ key: Phaser.Utils.Array.GetRandom(starterPool) || 'gun', rarity: 'common' }];
        this.maxWeaponSlots = 2;
        this.fixedWeapon = data?.equippedWeapon ? JSON.parse(JSON.stringify(data.equippedWeapon)) : null;

        // Groups (뱀서형 핵앤슬래시 밀도 대응 확장)
        this.bullets = this.physics.add.group({ defaultKey: 'bullet_effect', maxSize: 160 });
        this.missiles = this.physics.add.group({ defaultKey: 'missile_effect', maxSize: 12 });
        this.bossBullets = this.physics.add.group({ defaultKey: 'boss_bullet_effect', maxSize: 100 });
        this.itemDrops = this.physics.add.group();
        this.enemies = this.physics.add.group({ maxSize: 260 });
        this.bossGroup = this.physics.add.group();

        // Managers & Systems
        this.soundManager = new SoundManager();
        this.uiManager = new UIManager(this);
        this.weaponSystem = new WeaponSystem(this);
        this.stageManager = new StageManager(this);
        this.upgradeSystem = new UpgradeSystem(this);
        this.fieldObjectManager = new FieldObjectManager(this);

        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
        this.uiManager.updateGold(this.gold, this.relics.length);

        // Input (상시 자동공격 + 이동/대시/무기합체/오브젝트 상호작용)
        this.keys = this.input.keyboard.addKeys('W,A,S,D');
        this.input.keyboard.on('keydown-F', () => this.fuseWeapons());
        this.input.keyboard.on('keydown-E', () => this.fieldObjectManager.tryInteract());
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
        }).setOrigin(0.5).setDepth(30).setScrollFactor(0);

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

    spawnJackpotWeaponBurst(x, y, count = 3, includePotion = false, minRarity = 'rare') {
        const currentStage = typeof this.stageManager?.currentStage === 'number' ? this.stageManager.currentStage : 99;
        const weaponKeys = Object.keys(itemMap).filter(
            k => itemMap[k].type === 'weapon' && (itemMap[k].minStage || 1) <= currentStage
        );
        const cam = this.cameras.main;

        const maxW = this.worldWidth || cam.width;
        const maxH = this.worldHeight || cam.height;

        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 / count) * i + Phaser.Math.FloatBetween(-0.25, 0.25);
            const dx = Phaser.Math.Clamp(x + Math.cos(angle) * 48, 40, maxW - 40);
            const dy = Phaser.Math.Clamp(y + Math.sin(angle) * 48, 60, maxH - 80);
            const rarity = rollDropRarity(currentStage, { minRarity, luckBonus: 0.25 });
            this.dropItem(dx, dy, Phaser.Utils.Array.GetRandom(weaponKeys), rarity);
        }
        if (includePotion) {
            this.dropItem(
                Phaser.Math.Clamp(x, 40, maxW - 40),
                Phaser.Math.Clamp(y, 60, maxH - 80),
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

    handleDamage(entity, damage, tagColor = null, dmgOpts = {}) {
        if (!entity || !entity.active) return;

        const isBossEntity = entity instanceof Boss;
        if (isBossEntity && entity.isPhaseTransitioning) return;

        const traits = dmgOpts.traits || this.fixedWeapon?.traits || [];
        const stacks = dmgOpts.traitStacks || this.fixedWeapon?.traitStacks || {};

        const effCritChance = Math.min(0.95, (this.critChance || 0.12) + (dmgOpts.bonusCritChance || 0));
        const effCritMult = (this.critMultiplier || 2.0) + (dmgOpts.bonusCritMult || 0);
        const isCrit = Math.random() < effCritChance;
        let baseDamage = damage * (this.upgradeSystem?.damageMultiplier ?? 1);

        // 처형(execute): 보스 추가 피해 / 일반 몬스터 저체력 즉사
        let wasExecuted = false;
        if (traits.includes('execute')) {
            const exStack = stacks.execute || 1;
            if (isBossEntity) {
                baseDamage *= (exStack >= 2 ? 1.55 : 1.35);
            } else if (entity.maxHp && (entity.hp / entity.maxHp) <= (exStack >= 2 ? 0.32 : 0.24)) {
                wasExecuted = true;
            }
        }

        const rawDamage = wasExecuted ? (entity.hp + 1) : (isCrit ? baseDamage * effCritMult : baseDamage);

        let appliedDamage = rawDamage;
        if (isBossEntity && typeof entity.applyBossDamage === 'function') {
            appliedDamage = entity.applyBossDamage(rawDamage);
            if (appliedDamage <= 0) return;
        } else {
            entity.hp -= appliedDamage;
        }

        if (wasExecuted) {
            tagColor = '#ff2266';
            this.spawnDamageText(entity.x, entity.y - 18, 999, true, '#ff2266');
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
            const activeTraits = this.fixedWeapon?.traits || [];
            const activeStacks = this.fixedWeapon?.traitStacks || {};
            const wealthStack = activeTraits.includes('wealth') ? (activeStacks.wealth || 1) : 0;
            const wealthScoreMult = wealthStack > 0 ? (1 + 0.35 * wealthStack) : 1;

            const gainedScore = Math.round((isBoss
                ? (entity.scoreValue || 1000)
                : Math.max(2, Math.round((entity.scoreValue || 10) * 0.25))) * wealthScoreMult);
            this.score += gainedScore;
            this.uiManager.updateScore(this.score);
            this.uiManager.updateLevel(this.upgradeSystem.level, this.score, this.upgradeSystem.nextLevelScore);

            // 흡혈(lifesteal): 처치 시 확률적 HP 회복
            if (activeTraits.includes('lifesteal') && this.player?.active) {
                const lsStack = activeStacks.lifesteal || 1;
                if (Math.random() < (0.18 + (lsStack - 1) * 0.12)) {
                    const healAmt = lsStack >= 2 ? 4 : 2;
                    this.player.health = Math.min(this.player.maxHealth, this.player.health + healAmt);
                    this.uiManager.updateHealthBar(this.player.health, this.player.maxHealth);
                }
            }

            // 맹독(poison) 사망 시 주변 전염
            if (!isBoss && entity._poisonStacks > 0) {
                const px = entity.x;
                const py = entity.y;
                this.enemies.children.each(other => {
                    if (other.active && other !== entity && Phaser.Math.Distance.Between(px, py, other.x, other.y) <= 115) {
                        this._applyPoison(other, Math.max(6, Math.round((this.fixedWeapon?.damage || 16) * 0.35)), 1);
                    }
                });
            }

            if (isBoss) {
                const bx = entity.x;
                const by = entity.y;
                entity.die();
                this.stageManager.onBossKilled(bx, by);
            } else {
                const baseGold = entity.isGoldenMimic ? 60 : 3;
                const goldGain = Math.max(1, Math.round(baseGold * (this.goldMult || 1) * (1 + wealthStack * 0.35)));
                this.addGold(goldGain);

                if (entity.isGoldenMimic) {
                    this.soundManager.playJackpot();
                    this.cameras.main.shake(180, 0.01);
                    this.spawnJackpotWeaponBurst(entity.x, entity.y, 3, false, 'rare');
                    this.showCenterToast('★ 황금 미믹 격파! 희귀+ 무기 3개 잭팟! ★', '#ffd700');
                } else {
                    const dropChance = 9 + (this.dropRateBonus || 0) + (wealthStack * 4);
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

    dropItem(x, y, itemKey, forcedRarity = null) {
        const itemData = itemMap[itemKey];
        if (!itemData) return;

        const currentStage = typeof this.stageManager?.currentStage === 'number' ? this.stageManager.currentStage : 3;
        const rarity = itemData.type === 'weapon'
            ? (forcedRarity || rollDropRarity(currentStage))
            : 'common';
        const rarityInfo = getRarityInfo(rarity);

        const auraColor = itemData.type === 'heal' ? 0x00ff88 : rarityInfo.hex;
        const auraAlpha = rarity === 'legendary' ? 0.55 : (rarity === 'treasure' ? 0.45 : 0.3);
        const aura = this.add.circle(x, y, rarity === 'legendary' ? 26 : 22, auraColor, auraAlpha)
            .setStrokeStyle(rarity === 'common' ? 0 : 2, auraColor, 0.9)
            .setDepth(1);

        const dropScale = itemData.sheet === 'weapon_sprites' ? 1.2 : 0.085;
        const drop = this.itemDrops.create(x, y, itemData.sheet || 'item_sprites', itemData.frame)
            .setScale(dropScale)
            .setTint(itemData.tint ?? 0xffffff)
            .setDepth(2);
        drop.itemKey = itemKey;
        drop.rarity = rarity;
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

        this.handleDamage(target, projectile.customDamage ?? weaponStats.gun.damage, null, {
            bonusCritChance: projectile.bonusCritChance || 0,
            bonusCritMult: projectile.bonusCritMult || 0,
            traits: projectile.onHitTraits,
            traitStacks: projectile.traitStacks
        });
        this.triggerOnHitTraits(projectile, target);
        if (!projectile.pierce && projectile.active) {
            projectile.destroy();
        }
    }

    _applyBurn(target, tickDmg, stack = 1) {
        if (!target?.active) return;
        if (target._burnTimer) target._burnTimer.remove(false);
        target._burnTimer = this.time.addEvent({
            delay: 500,
            repeat: stack >= 2 ? 6 : 4,
            callback: () => {
                if (!target.active || this.gameOver) return;
                this.handleDamage(target, tickDmg, '#ff6622');
            }
        });
    }

    _applyPoison(target, tickDmg, stack = 1) {
        if (!target?.active) return;
        target._poisonStacks = Math.min(4, (target._poisonStacks || 0) + stack);
        if (target._poisonTimer) target._poisonTimer.remove(false);
        target._poisonTimer = this.time.addEvent({
            delay: 600,
            repeat: 5,
            callback: () => {
                if (!target.active || this.gameOver) return;
                const dmg = Math.max(4, Math.round(tickDmg * (0.65 + (target._poisonStacks || 1) * 0.35)));
                this.handleDamage(target, dmg, '#44ff66');
            }
        });
    }

    _spawnAcidZone(x, y, tickDmg, stack = 1) {
        const now = this.time.now;
        if (this.activeAcidZones >= 4 || now - this._lastAcidZoneTime < 420) return;
        this._lastAcidZoneTime = now;
        this.activeAcidZones++;

        const radius = stack >= 2 ? 78 : 58;
        const pool = this.add.circle(x, y, radius, 0x22cc55, 0.24)
            .setStrokeStyle(2, 0x66ff88, 0.8)
            .setDepth(3);

        const tickEvt = this.time.addEvent({
            delay: 400,
            repeat: stack >= 2 ? 6 : 4,
            callback: () => {
                if (!pool.active || this.gameOver) return;
                const targets = [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].filter(t => t.active);
                for (const t of targets) {
                    if (Phaser.Math.Distance.Between(x, y, t.x, t.y) <= radius) {
                        this.handleDamage(t, tickDmg, '#66ff88');
                    }
                }
            }
        });

        this.time.delayedCall(stack >= 2 ? 2800 : 2100, () => {
            tickEvt.remove(false);
            if (pool.active) pool.destroy();
            this.activeAcidZones = Math.max(0, this.activeAcidZones - 1);
        });
    }

    _spawnBlackhole(x, y, tickDmg, stack = 1) {
        const now = this.time.now;
        if (this.activeBlackholes >= 2 || now - this._lastBlackholeTime < 900) return;
        this._lastBlackholeTime = now;
        this.activeBlackholes++;

        const radius = stack >= 2 ? 145 : 110;
        const vortex = this.add.circle(x, y, radius * 0.35, 0x6b21a8, 0.42)
            .setStrokeStyle(3, 0xc084fc, 0.9)
            .setDepth(4);

        const pullEvt = this.time.addEvent({
            delay: 40,
            repeat: stack >= 2 ? 36 : 26,
            callback: () => {
                if (!vortex.active || this.gameOver) return;
                vortex.rotation += 0.2;
                this.enemies.children.each(e => {
                    if (!e.active) return;
                    const dist = Phaser.Math.Distance.Between(e.x, e.y, x, y);
                    if (dist <= radius && dist > 10) {
                        const ang = Phaser.Math.Angle.Between(e.x, e.y, x, y);
                        e.x += Math.cos(ang) * (stack >= 2 ? 3.8 : 2.6);
                        e.y += Math.sin(ang) * (stack >= 2 ? 3.8 : 2.6);
                    }
                });
            }
        });

        this.time.delayedCall(stack >= 2 ? 1500 : 1100, () => {
            pullEvt.remove(false);
            if (vortex.active) {
                this.weaponSystem?.spawnExplosionFx(x, y, radius * 0.75, 0xa855f7);
                const targets = [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].filter(t => t.active);
                for (const t of targets) {
                    if (Phaser.Math.Distance.Between(x, y, t.x, t.y) <= radius * 0.8) {
                        this.handleDamage(t, tickDmg, '#c084fc');
                    }
                }
                vortex.destroy();
            }
            this.activeBlackholes = Math.max(0, this.activeBlackholes - 1);
        });
    }

    _spawnOrbitBlade(damage, stack = 1) {
        if (this.activeOrbitBlades >= 4 || !this.player?.active) return;
        this.activeOrbitBlades++;

        const blade = this.bullets.get(this.player.x, this.player.y);
        if (!blade) {
            this.activeOrbitBlades = Math.max(0, this.activeOrbitBlades - 1);
            return;
        }
        this.weaponSystem.initBullet(blade, {
            texture: 'fx_slash_wave',
            scale: stack >= 2 ? 0.85 : 0.65,
            bodySize: 28,
            damage: Math.max(10, Math.round(damage * 0.75)),
            pierce: true,
            tint: 0x38bdf8,
            angularVelocity: 600
        });
        const startAng = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const radius = stack >= 2 ? 95 : 75;
        let step = 0;
        const evt = this.time.addEvent({
            delay: 16,
            repeat: 150,
            callback: () => {
                if (!blade.active || !this.player?.active) { evt.remove(false); return; }
                step++;
                const a = startAng + step * 0.14;
                blade.setPosition(this.player.x + Math.cos(a) * radius, this.player.y + Math.sin(a) * radius);
            }
        });
        this.time.delayedCall(2500, () => {
            evt.remove(false);
            if (blade.active) blade.destroy();
            this.activeOrbitBlades = Math.max(0, this.activeOrbitBlades - 1);
        });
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
        if (traits.includes('knockback') && hitTarget.active && !(hitTarget instanceof Boss) && hitTarget.body) {
            const kbStack = stacks.knockback || 1;
            const pushAngle = this.player
                ? Phaser.Math.Angle.Between(this.player.x, this.player.y, hitTarget.x, hitTarget.y)
                : (projectile.rotation || 0);
            const pushDist = kbStack >= 2 ? 32 : 20;
            hitTarget.x += Math.cos(pushAngle) * pushDist;
            hitTarget.y += Math.sin(pushAngle) * pushDist;
        }
        if (traits.includes('burn') && hitTarget.active) {
            const bStack = stacks.burn || 1;
            const tickDmg = Math.max(5, Math.round((projectile.customDamage ?? 16) * (bStack >= 2 ? 0.35 : 0.24)));
            this._applyBurn(hitTarget, tickDmg, bStack);
        }
        if (traits.includes('poison') && hitTarget.active) {
            const pStack = stacks.poison || 1;
            const tickDmg = Math.max(5, Math.round((projectile.customDamage ?? 16) * 0.26));
            this._applyPoison(hitTarget, tickDmg, pStack);
        }
        if (traits.includes('acidZone')) {
            const aStack = stacks.acidZone || 1;
            const tickDmg = Math.max(6, Math.round((projectile.customDamage ?? 16) * (aStack >= 2 ? 0.42 : 0.3)));
            this._spawnAcidZone(hitTarget.x, hitTarget.y, tickDmg, aStack);
        }
        if (traits.includes('blackhole')) {
            const bhStack = stacks.blackhole || 1;
            const burstDmg = Math.max(12, Math.round((projectile.customDamage ?? 18) * (bhStack >= 2 ? 1.15 : 0.85)));
            this._spawnBlackhole(hitTarget.x, hitTarget.y, burstDmg, bhStack);
        }
        if (traits.includes('orbitBlade')) {
            const obStack = stacks.orbitBlade || 1;
            if (Math.random() < (0.26 + (obStack - 1) * 0.12)) {
                this._spawnOrbitBlade(projectile.customDamage ?? 18, obStack);
            }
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
        const overlay = this.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.78).setDepth(25).setScrollFactor(0);
        const box = this.add.rectangle(cam.width / 2, cam.height / 2, 540, 300, 0x1a1a2e, 0.96)
            .setStrokeStyle(4, customWeapon.rarityHex || 0x66ccff)
            .setDepth(26)
            .setScrollFactor(0);
        const header = this.add.text(cam.width / 2, cam.height / 2 - 108, '무기 조합 가챠 중...', {
            fontSize: '20px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);
        const iconPreview = this.add.sprite(cam.width / 2, cam.height / 2 - 52, 'weapon_sprites', customWeapon.frame ?? 0)
            .setScale(1.8)
            .setVisible(false)
            .setDepth(27)
            .setScrollFactor(0);
        const slotText = this.add.text(cam.width / 2, cam.height / 2 + 8, '???', {
            fontSize: '22px',
            fill: '#ffffff',
            fontStyle: 'bold',
            align: 'center',
            wordWrap: { width: 470 }
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);
        const statText = this.add.text(cam.width / 2, cam.height / 2 + 54, '', {
            fontSize: '14px',
            fill: '#93c5fd',
            align: 'center'
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);
        const traitText = this.add.text(cam.width / 2, cam.height / 2 + 95, '', {
            fontSize: '14px',
            fill: '#00ff88',
            align: 'center',
            wordWrap: { width: 470 }
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);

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

                    const rLabel = customWeapon.rarityLabel || customWeapon.tier || '보통';
                    const banner = customWeapon.hiddenRecipe
                        ? `★ 히든 레시피 발동! [${rLabel}] ★`
                        : (customWeapon.promoted
                            ? `★ 등급 승급! [${rLabel}] 돌파! ★`
                            : (customWeapon.isOverclock
                                ? `★ OVERCLOCK 대성공! [${rLabel}] ★`
                                : `★ ${ingredients.length}개 무기 합체 성공! [${rLabel}] ★`));

                    header.setText(banner);
                    header.setColor(customWeapon.rarityColor || '#ffd700');
                    iconPreview.setTint(customWeapon.tint ?? 0xffffff).setVisible(true);
                    slotText.setText(customWeapon.label);
                    slotText.setColor(customWeapon.rarityColor || '#ffd700');
                    const slotStatus = `${(customWeapon.traits || []).length}/${customWeapon.maxTraitSlots || 4}`;
                    statText.setText(`등급: ${rLabel} | 공격력: ${customWeapon.damage} | 쿨타임: ${customWeapon.cooldown}ms | 슬롯: ${slotStatus}`);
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
            const entry = { key: drop.itemKey, rarity: drop.rarity || 'common' };
            const rarityInfo = getRarityInfo(entry.rarity);
            if (this.weaponInventory.length < this.maxWeaponSlots) {
                this.weaponInventory.push(entry);
            } else {
                this.weaponInventory[this.weaponInventory.length - 1] = entry;
            }
            this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
            const label = weaponStats[drop.itemKey]?.label || drop.itemKey;
            const pickupText = this.add.text(player.x, player.y - 38, `[${rarityInfo.label}] ${label} 습득!`, {
                fontSize: entry.rarity === 'legendary' ? '18px' : '15px',
                fontFamily: 'Arial, sans-serif',
                fontStyle: 'bold',
                color: rarityInfo.color,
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

    addGold(amount) {
        this.gold = Math.max(0, (this.gold || 0) + amount);
        this.uiManager?.updateGold(this.gold, this.relics?.length || 0);
    }

    grantBossRelic(relic) {
        if (!relic) return;
        this.relics.push(relic);
        this.uiManager?.updateGold(this.gold, this.relics.length);

        if (relic.id === 'golden_heart') {
            this.player.maxHealth += 30;
            this.player.health = Math.min(this.player.maxHealth, this.player.health + 40);
            this.goldMult = Number(((this.goldMult || 1) + 0.4).toFixed(2));
            this.uiManager?.updateHealthBar(this.player.health, this.player.maxHealth);
        } else if (relic.id === 'fury_sigil') {
            if (this.upgradeSystem) {
                this.upgradeSystem.damageMultiplier = Number((this.upgradeSystem.damageMultiplier + 0.25).toFixed(2));
            }
            this.critChance = Math.min(0.88, (this.critChance || 0.12) + 0.08);
            this.dashCooldown = Math.max(650, Math.round(this.dashCooldown * 0.75));
        } else if (relic.id === 'laser_core') {
            this.time.addEvent({
                delay: 5500,
                loop: true,
                callback: () => {
                    if (this.gameOver || this.isModalOpen || this.isFusing || this.upgradeSystem?.isChoosing || !this.player?.active) return;
                    const target = this.getAimTarget();
                    if (!target) return;
                    const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, target.worldX, target.worldY);
                    const ex = this.player.x + Math.cos(angle) * 650;
                    const ey = this.player.y + Math.sin(angle) * 650;
                    const g = this.add.graphics().setDepth(13);
                    g.lineStyle(18, 0xff2266, 0.4).lineBetween(this.player.x, this.player.y, ex, ey);
                    g.lineStyle(6, 0xffffff, 1).lineBetween(this.player.x, this.player.y, ex, ey);
                    this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
                    const line = new Phaser.Geom.Line(this.player.x, this.player.y, ex, ey);
                    const dmg = Math.max(45, Math.round((this.fixedWeapon?.damage || 28) * 2.2));
                    [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].forEach(t => {
                        if (t.active && Phaser.Geom.Intersects.LineToCircle(line, new Phaser.Geom.Circle(t.x, t.y, 28))) {
                            this.handleDamage(t, dmg, '#ff4488');
                        }
                    });
                    this.soundManager?.playShoot();
                }
            });
        } else if (relic.id === 'gravity_core') {
            this.time.addEvent({
                delay: 6500,
                loop: true,
                callback: () => {
                    if (this.gameOver || this.isModalOpen || this.isFusing || this.upgradeSystem?.isChoosing || !this.player?.active) return;
                    const dmg = Math.max(40, Math.round((this.fixedWeapon?.damage || 25) * 1.9));
                    this._spawnBlackhole(this.player.x, this.player.y, dmg, 2);
                }
            });
        } else if (relic.id === 'orbital_meteor') {
            this.time.addEvent({
                delay: 5000,
                loop: true,
                callback: () => {
                    if (this.gameOver || this.isModalOpen || this.isFusing || this.upgradeSystem?.isChoosing || !this.player?.active) return;
                    const targets = [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].filter(t => t.active);
                    if (targets.length === 0) return;
                    const dmg = Math.max(38, Math.round((this.fixedWeapon?.damage || 24) * 1.8));
                    for (let i = 0; i < 3; i++) {
                        this.time.delayedCall(i * 180, () => {
                            if (this.gameOver || !this.player?.active) return;
                            const pick = Phaser.Utils.Array.GetRandom(targets);
                            if (!pick?.active) return;
                            this.weaponSystem?.spawnExplosionFx(pick.x, pick.y, 85, 0xff5500);
                            [...this.enemies.getChildren(), ...this.bossGroup.getChildren()].forEach(t => {
                                if (t.active && Phaser.Math.Distance.Between(pick.x, pick.y, t.x, t.y) <= 85) {
                                    this.handleDamage(t, dmg, '#ff8833');
                                }
                            });
                        });
                    }
                }
            });
        }
    }

    showBossRewardModal(stageNumber, onComplete) {
        this.isModalOpen = true;
        this.physics.pause();

        const cam = this.cameras.main;
        const cx = cam.width / 2;
        const cy = cam.height / 2;
        const ui = [];

        // 보물~전설 확정 무기 1정 생성 (후반 챕터일수록 전설 확률 상승)
        const weaponKeys = Object.keys(itemMap).filter(k => itemMap[k].type === 'weapon');
        const isLeg = Math.random() < Math.min(0.75, 0.3 + (typeof stageNumber === 'number' ? stageNumber * 0.1 : 0.2));
        const forcedRarity = isLeg ? 'legendary' : 'treasure';
        const rewardWeapon = ProceduralWeaponGenerator.generate(
            [
                { key: Phaser.Utils.Array.GetRandom(weaponKeys), rarity: forcedRarity },
                { key: Phaser.Utils.Array.GetRandom(weaponKeys), rarity: forcedRarity }
            ],
            { forcedRarity }
        );

        const overlay = this.add.rectangle(cx, cy, cam.width, cam.height, 0x000000, 0.82).setDepth(26).setScrollFactor(0);
        const title = this.add.text(cx, 44, `👑 CHAPTER ${stageNumber} BOSS CLEAR — 전리품 상자 👑`, {
            fontSize: '23px',
            fill: '#fbbf24',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);

        // 상단: 확정 보물/전설 무기 패널
        const wPanel = this.add.rectangle(cx, 148, 660, 124, 0x1e1b4b, 0.96)
            .setStrokeStyle(3, rewardWeapon.rarityHex, 1)
            .setDepth(27).setScrollFactor(0);
        const wIcon = this.add.sprite(cx - 275, 148, 'weapon_sprites', rewardWeapon.frame ?? 0)
            .setScale(1.8).setTint(rewardWeapon.tint ?? 0xffffff).setDepth(28).setScrollFactor(0);
        const wName = this.add.text(cx - 215, 110, `[${rewardWeapon.rarityLabel}] ${rewardWeapon.label}`, {
            fontSize: '16px',
            fill: rewardWeapon.rarityColor,
            fontStyle: 'bold',
            wordWrap: { width: 390 }
        }).setDepth(28).setScrollFactor(0);
        const wStats = this.add.text(cx - 215, 138, `DMG ${rewardWeapon.damage} | ${rewardWeapon.cooldown}ms | 슬롯 ${rewardWeapon.traits.length}/${rewardWeapon.maxTraitSlots}\n특성: ${rewardWeapon.traitLabels.join(' · ')}`, {
            fontSize: '13px',
            fill: '#e2e8f0',
            lineSpacing: 4
        }).setDepth(28).setScrollFactor(0);

        let weaponHandled = false;
        const equipBtn = this.add.rectangle(cx + 220, 124, 165, 34, 0x047857, 0.95)
            .setStrokeStyle(2, 0x34d399, 1).setDepth(28).setScrollFactor(0).setInteractive({ useHandCursor: true });
        const equipTxt = this.add.text(cx + 220, 124, '교체 장착', { fontSize: '14px', fill: '#fff', fontStyle: 'bold' })
            .setOrigin(0.5).setDepth(29).setScrollFactor(0);

        const absorbBtn = this.add.rectangle(cx + 220, 170, 165, 34, 0x6d28d9, 0.95)
            .setStrokeStyle(2, 0xc084fc, 1).setDepth(28).setScrollFactor(0).setInteractive({ useHandCursor: true });
        const absorbTxt = this.add.text(cx + 220, 170, this.fixedWeapon ? '현재 무기에 흡수' : '인벤토리 보관', { fontSize: '13px', fill: '#fff', fontStyle: 'bold' })
            .setOrigin(0.5).setDepth(29).setScrollFactor(0);

        const markWeaponDone = (msg) => {
            weaponHandled = true;
            equipBtn.disableInteractive().setFillStyle(0x334155, 0.7);
            absorbBtn.disableInteractive().setFillStyle(0x334155, 0.7);
            equipTxt.setText(msg).setColor('#fde047');
            absorbTxt.setText('아래 유물 1개 선택').setColor('#94a3b8');
        };

        equipBtn.on('pointerdown', () => {
            if (weaponHandled) return;
            this.fixedWeapon = rewardWeapon;
            this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
            this.soundManager?.playFanfare();
            markWeaponDone('✓ 교체 장착 완료!');
        });

        absorbBtn.on('pointerdown', () => {
            if (weaponHandled) return;
            if (this.fixedWeapon) {
                this.fixedWeapon = ProceduralWeaponGenerator.attach(this.fixedWeapon, [{ key: rewardWeapon.baseId, rarity: rewardWeapon.rarity }]);
                this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
                this.soundManager?.playJackpot();
                markWeaponDone('✓ 흡수 강화 완료!');
            } else {
                this.fixedWeapon = rewardWeapon;
                this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
                this.soundManager?.playFanfare();
                markWeaponDone('✓ 무기 장착 완료!');
            }
        });

        ui.push(overlay, title, wPanel, wIcon, wName, wStats, equipBtn, equipTxt, absorbBtn, absorbTxt);

        // 하단: 보스 유물(Relic) 3택 1
        const relicHeader = this.add.text(cx, 240, '보스 고유 유물 1개를 선택하여 다음 챕터로 진행하세요', {
            fontSize: '16px',
            fill: '#38bdf8',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(27).setScrollFactor(0);
        ui.push(relicHeader);

        const relicPool = [
            { id: 'laser_core', title: '⚡ 레이저 코어', desc: '5.5초마다 가장 가까운 적에게\n관통 미니 가스터 레이저 발사' },
            { id: 'gravity_core', title: '🌀 중력장 생성기', desc: '6.5초마다 주변 적을 끌어당겨\n보라색 충격파 대폭발' },
            { id: 'orbital_meteor', title: '☄ 궤도 폭격기', desc: '5초마다 적 머리 위로\n3연속 화염 메테오 투하' },
            { id: 'golden_heart', title: '💛 황금 심장', desc: '최대 HP +30 · 즉시 HP +40\n골드 획득량 +40% 영구 증가' },
            { id: 'fury_sigil', title: '🔥 폭주의 인장', desc: '공격력 +25% · 치명타 +8%\n대시 쿨타임 -25% 단축' }
        ];
        const choices = Phaser.Utils.Array.Shuffle([...relicPool]).slice(0, 3);
        const cardW = 205;
        const cardH = 195;
        const gap = 22;
        const startX = cx - (cardW + gap);

        choices.forEach((relic, idx) => {
            const x = startX + idx * (cardW + gap);
            const y = 378;
            const card = this.add.rectangle(x, y, cardW, cardH, 0x0f172a, 0.96)
                .setStrokeStyle(3, 0xfbbf24, 1)
                .setDepth(27).setScrollFactor(0)
                .setInteractive({ useHandCursor: true });
            const rTitle = this.add.text(x, y - 55, relic.title, {
                fontSize: '17px',
                fill: '#fde047',
                fontStyle: 'bold',
                align: 'center'
            }).setOrigin(0.5).setDepth(28).setScrollFactor(0);
            const rDesc = this.add.text(x, y + 14, relic.desc, {
                fontSize: '13px',
                fill: '#f1f5f9',
                align: 'center',
                lineSpacing: 6,
                wordWrap: { width: cardW - 20 }
            }).setOrigin(0.5).setDepth(28).setScrollFactor(0);

            card.on('pointerover', () => card.setScale(1.04));
            card.on('pointerout', () => card.setScale(1));
            card.on('pointerdown', () => {
                if (!weaponHandled && !this.fixedWeapon) {
                    this.fixedWeapon = rewardWeapon;
                    this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);
                }
                this.grantBossRelic(relic);
                this.soundManager?.playJackpot();
                ui.forEach(o => { if (o && o.active !== false) o.destroy(); });
                this.isModalOpen = false;
                this.physics.resume();
                onComplete?.();
            });
            ui.push(card, rTitle, rDesc);
        });
    }

    _saveRunProgress(cleared = false) {
        if (this._runRecorded) return null;
        this._runRecorded = true;
        return saveManager.recordRunResult({
            score: this.score,
            chapter: this.stageManager?.currentStage || 1,
            gold: this.gold,
            weapon: this.fixedWeapon,
            cleared
        });
    }

    showVictoryChoiceModal() {
        this.isModalOpen = true;
        this.physics.pause();
        const saved = this._saveRunProgress(true);
        const vaultMsg = saved?.vaultResult?.added
            ? '✓ 최종 조합 무기가 창고에 자동 보관되었습니다!'
            : (saved?.vaultResult?.reason === 'full' ? '⚠ 창고가 가득 차 무기를 보관하지 못했습니다.' : '');

        const cam = this.cameras.main;
        const cx = cam.width / 2;
        const cy = cam.height / 2;
        const ui = [];

        const overlay = this.add.rectangle(cx, cy, cam.width, cam.height, 0x000000, 0.85).setDepth(28).setScrollFactor(0);
        const box = this.add.rectangle(cx, cy, 580, 380, 0x0f172a, 0.98)
            .setStrokeStyle(4, 0xfbbf24, 1).setDepth(29).setScrollFactor(0);
        const header = this.add.text(cx, cy - 142, '🏆 VICTORY! 정규 런 클리어! 🏆', {
            fontSize: '28px',
            fill: '#fbbf24',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(30).setScrollFactor(0);

        const wLabel = this.fixedWeapon ? `[${this.fixedWeapon.rarityLabel}] ${this.fixedWeapon.label}` : '기본 무기';
        const relicNames = this.relics.length > 0 ? this.relics.map(r => r.title).join(', ') : '없음';
        const summary = this.add.text(cx, cy - 28,
            `최종 점수: ${this.score}  |  총 처치: ${this.stageManager?.totalKills || 0}  |  획득 골드: +${this.gold}G\n\n최종 무기: ${wLabel}\n보유 유물: ${relicNames}\n${vaultMsg}`,
            {
                fontSize: '14px',
                fill: '#e2e8f0',
                align: 'center',
                lineSpacing: 6,
                wordWrap: { width: 530 }
            }
        ).setOrigin(0.5).setDepth(30).setScrollFactor(0);

        const endlessBtn = this.add.rectangle(cx - 135, cy + 120, 230, 48, 0x7c2d12, 0.96)
            .setStrokeStyle(3, 0xf97316, 1).setDepth(30).setScrollFactor(0).setInteractive({ useHandCursor: true });
        const endlessTxt = this.add.text(cx - 135, cy + 120, '🔥 무한 심연(6+) 도전', {
            fontSize: '16px', fill: '#ffedd5', fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(31).setScrollFactor(0);

        const lobbyBtn = this.add.rectangle(cx + 135, cy + 120, 230, 48, 0x1e3a8a, 0.96)
            .setStrokeStyle(3, 0x38bdf8, 1).setDepth(30).setScrollFactor(0).setInteractive({ useHandCursor: true });
        const lobbyTxt = this.add.text(cx + 135, cy + 120, '🏛 로비 & 창고로 귀환', {
            fontSize: '16px', fill: '#e0f2fe', fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(31).setScrollFactor(0);

        endlessBtn.on('pointerdown', () => {
            this.isEndlessMode = true;
            this._runRecorded = false; // 무한 심연 추가 정산 허용
            ui.forEach(o => { if (o && o.active !== false) o.destroy(); });
            this.isModalOpen = false;
            this.physics.resume();
            this.stageManager.startStage(6);
        });

        lobbyBtn.on('pointerdown', () => {
            ui.forEach(o => { if (o && o.active !== false) o.destroy(); });
            this.isModalOpen = false;
            this.scene.start('StartScene');
        });

        ui.push(overlay, box, header, summary, endlessBtn, endlessTxt, lobbyBtn, lobbyTxt);
    }

    endGame(result = 'lose') {
        if (this.gameOver) return;
        this.gameOver = true;
        this.stageManager.clearTimers();
        this.physics.pause();
        const saved = this._saveRunProgress(result === 'win');
        const vaultMsg = saved?.vaultResult?.added
            ? '✓ 최종 조합 무기 창고 보관 완료!'
            : '';

        const cam = this.cameras.main;
        const title = result === 'win' ? 'VICTORY!' : 'GAME OVER';
        const color = result === 'win' ? '#00ff88' : '#ff4444';

        this.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.7).setDepth(10).setScrollFactor(0);
        this.add.text(cam.width / 2, cam.height / 2 - 90, title, { fontSize: '48px', fill: color, fontStyle: 'bold' }).setOrigin(0.5).setDepth(11).setScrollFactor(0);
        this.add.text(cam.width / 2, cam.height / 2 - 22, `Final Score: ${this.score}  |  Gold: +${this.gold}G\n${vaultMsg}`, {
            fontSize: '20px', fill: '#fde047', align: 'center', lineSpacing: 6
        }).setOrigin(0.5).setDepth(11).setScrollFactor(0);

        const restartBtn = this.add.text(cam.width / 2 - 115, cam.height / 2 + 65, '🔄 다시 도전', {
            fontSize: '20px',
            fill: '#ffff00',
            backgroundColor: '#333',
            padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(11).setScrollFactor(0).setInteractive({ useHandCursor: true });

        const lobbyBtn = this.add.text(cam.width / 2 + 115, cam.height / 2 + 65, '🏛 로비 & 창고', {
            fontSize: '20px',
            fill: '#38bdf8',
            backgroundColor: '#1e293b',
            padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(11).setScrollFactor(0).setInteractive({ useHandCursor: true });

        restartBtn.on('pointerdown', () => this.scene.restart({ equippedWeapon: saveManager.getEquippedWeapon() }));
        lobbyBtn.on('pointerdown', () => this.scene.start('StartScene'));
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
        if (!this.upgradeSystem?.isChoosing && !this.isFusing && !this.isModalOpen) {
            const aimTarget = this.getAimTarget();
            if (aimTarget) {
                this.weaponSystem.performAttack(aimTarget);
            }
        }

        // 대시 쿨타임 & 실시간 스탯 & 필드 오브젝트 & 미니맵 HUD 갱신
        const dashRemain = Math.max(0, this.dashCooldown - (time - this.lastDashTime));
        this.uiManager?.updateActionStatus(dashRemain);
        this.uiManager?.updateStats(this.upgradeSystem?.damageMultiplier ?? 1, this.critChance, this.playerSpeed);
        this.fieldObjectManager?.update();
        this.uiManager?.updateMinimap(this.player, this.enemies, this.bossGroup, this.itemDrops, this.fieldObjectManager?.objects);

        // Update Entities & Missiles
        this.weaponSystem.updateMissiles();
        this.enemies.children.each(enemy => enemy.active && enemy.update(time, delta));
        this.bossGroup.children.each(boss => boss.active && boss.update(time, delta));
    }
}
