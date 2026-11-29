import Phaser from 'phaser';
import Boss from '../sprites/Boss.js';
import UIManager from '../ui/UIManager.js';
import WeaponSystem from '../systems/WeaponSystem.js';
import StageManager from '../systems/StageManager.js';
import UpgradeSystem from '../systems/UpgradeSystem.js';
import ProceduralWeaponGenerator from '../systems/ProceduralWeaponGenerator.js';
import SoundManager from '../utils/SoundManager.js';
import { itemMap, weaponStats, weaponCombinations } from '../config/gameConfig.js';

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
        this.load.spritesheet('weapon_sprites', 'assets/images/weapons_sheet.png', { frameWidth: 275, frameHeight: 384 });

        // 파티클용 작은 도트 텍스처 생성
        const g = this.add.graphics();
        g.fillStyle(0xffffff, 1).fillRect(0, 0, 6, 6).generateTexture('hit_particle', 6, 6);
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
        this.weaponInventory = ['gun'];
        this.maxWeaponSlots = 2;
        this.fixedWeapon = null;

        // Groups
        this.bullets = this.physics.add.group({ defaultKey: 'bullet_effect', maxSize: 30 });
        this.missiles = this.physics.add.group({ defaultKey: 'missile_effect', maxSize: 10 });
        this.bossBullets = this.physics.add.group({ defaultKey: 'boss_bullet_effect', maxSize: 80 });
        this.itemDrops = this.physics.add.group();
        this.enemies = this.physics.add.group({ maxSize: 20 });
        this.bossGroup = this.physics.add.group();

        // Managers & Systems
        this.soundManager = new SoundManager();
        this.uiManager = new UIManager(this);
        this.weaponSystem = new WeaponSystem(this);
        this.stageManager = new StageManager(this);
        this.upgradeSystem = new UpgradeSystem(this);

        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);

        // Input
        this.keys = this.input.keyboard.addKeys('W,A,S,D');
        this.input.keyboard.on('keydown-F', () => this.fuseWeapons());
        this.input.on('pointerdown', (pointer) => this.weaponSystem.performAttack(pointer));

        // Collisions
        this.physics.add.collider(this.bullets, this.enemies, (projectile, enemy) => {
            this.handleDamage(enemy, projectile.customDamage ?? weaponStats.gun.damage);
            this.triggerOnHitTraits(projectile, enemy);
            if (!projectile.pierce) projectile.destroy();
        });
        this.physics.add.overlap(this.bullets, this.bossGroup, (projectile, boss) => {
            this.handleDamage(boss, projectile.customDamage ?? weaponStats.gun.damage);
            this.triggerOnHitTraits(projectile, boss);
            if (!projectile.pierce) projectile.destroy();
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

    spawnHitParticles(x, y, tint = 0xffcc00) {
        const particles = this.add.particles(x, y, 'hit_particle', {
            speed: { min: 40, max: 140 },
            scale: { start: 1, end: 0 },
            lifespan: 250,
            quantity: 6,
            tint
        });
        this.time.delayedCall(300, () => particles.destroy());
    }

    handleDamage(entity, damage) {
        if (!entity || !entity.active) return;

        const finalDamage = damage * (this.upgradeSystem?.damageMultiplier ?? 1);
        entity.hp -= finalDamage;
        this.soundManager.playHit();
        this.spawnHitParticles(entity.x, entity.y, entity instanceof Boss ? 0xff4444 : 0xffcc00);

        entity.setTint(0xff0000);
        this.time.delayedCall(100, () => {
            if (entity.active) entity.clearTint();
        });

        if (entity instanceof Boss) {
            this.uiManager.updateBossHealthBar(entity);
        }

        if (entity.hp <= 0) {
            this.score += entity.scoreValue || 10;
            this.uiManager.updateScore(this.score);
            this.uiManager.updateLevel(this.upgradeSystem.level, this.score, this.upgradeSystem.nextLevelScore);

            if (entity instanceof Boss) {
                entity.die();
                this.stageManager.onBossKilled();
            } else {
                const dropRoll = Phaser.Math.Between(1, 100);
                if (dropRoll <= 30) {
                    const dropKeys = Object.keys(itemMap);
                    this.dropItem(entity.x, entity.y, Phaser.Utils.Array.GetRandom(dropKeys));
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

        const dropScale = itemData.sheet === 'weapon_sprites' ? 0.14 : 0.085;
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

    triggerOnHitTraits(projectile, hitTarget) {
        const traits = projectile.onHitTraits;
        if (!traits || traits.length === 0) return;

        if (traits.includes('explodeOnHit')) {
            const blast = this.add.circle(hitTarget.x, hitTarget.y, 70, 0xff5500, 0.4);
            this.time.delayedCall(120, () => blast.destroy());
            this.enemies.children.each(e => {
                if (e.active && e !== hitTarget && Phaser.Math.Distance.Between(hitTarget.x, hitTarget.y, e.x, e.y) <= 70) {
                    this.handleDamage(e, 1);
                }
            });
        }
        if (traits.includes('chainLightning')) {
            const other = this.enemies.getChildren().find(
                e => e.active && e !== hitTarget && Phaser.Math.Distance.Between(hitTarget.x, hitTarget.y, e.x, e.y) <= 150
            );
            if (other) {
                const g = this.add.graphics().lineStyle(2, 0x00ffff, 1).lineBetween(hitTarget.x, hitTarget.y, other.x, other.y);
                this.time.delayedCall(100, () => g.destroy());
                this.handleDamage(other, 1);
            }
        }
    }

    fuseWeapons() {
        if (this.gameOver || this.upgradeSystem.isChoosing || this.isFusing) return;
        if (this.weaponInventory.length < 2) return;

        this.isFusing = true;
        this.physics.pause();

        const ingredients = [...this.weaponInventory];
        this.weaponInventory = ['gun'];
        const customWeapon = ProceduralWeaponGenerator.generate(ingredients);
        this.fixedWeapon = customWeapon;
        this.uiManager.updateWeaponSlots(this.weaponInventory, this.maxWeaponSlots, this.fixedWeapon);

        const cam = this.cameras.main;
        const overlay = this.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.75).setDepth(25);
        const box = this.add.rectangle(cam.width / 2, cam.height / 2, 460, 220, 0x1a1a2e, 0.95)
            .setStrokeStyle(4, 0xffd700)
            .setDepth(26);
        const header = this.add.text(cam.width / 2, cam.height / 2 - 75, '무기 조합 가챠 중...', {
            fontSize: '20px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(27);
        const slotText = this.add.text(cam.width / 2, cam.height / 2 - 10, '???', {
            fontSize: '26px',
            fill: '#ffffff',
            fontStyle: 'bold',
            align: 'center',
            wordWrap: { width: 420 }
        }).setOrigin(0.5).setDepth(27);
        const traitText = this.add.text(cam.width / 2, cam.height / 2 + 50, '', {
            fontSize: '15px',
            fill: '#00ff88',
            align: 'center'
        }).setOrigin(0.5).setDepth(27);

        const fakeNames = ['폭발하는 권총', '유도 대검', '수상한 마법봉', '거대한 산탄총', '번개 부메랑', '혼돈의 폭탄'];
        let step = 0;
        const totalSteps = 12;

        const spinTimer = this.time.addEvent({
            delay: 90,
            repeat: totalSteps - 1,
            callback: () => {
                step++;
                this.soundManager.playGachaTick();
                slotText.setText(Phaser.Utils.Array.GetRandom(fakeNames));
                slotText.setColor(Phaser.Display.Color.RandomRGB(150, 255).rgba);

                if (step >= totalSteps) {
                    this.soundManager.playFanfare();
                    header.setText(`★ ${ingredients.length}개 무기 대합체 성공! ★`);
                    slotText.setText(customWeapon.label);
                    slotText.setColor('#ffd700');
                    traitText.setText(`[특성: ${customWeapon.traitLabels.join(' + ')}]\n\n클릭하여 전투 재개`);

                    overlay.setInteractive({ useHandCursor: true }).once('pointerdown', () => {
                        [overlay, box, header, slotText, traitText].forEach(o => o.destroy());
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

        // Player Movement
        if (!this.player.isBeingKnockedBack) {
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

        // Update Entities & Missiles
        this.weaponSystem.updateMissiles();
        this.enemies.children.each(enemy => enemy.active && enemy.update(time, delta));
        this.bossGroup.children.each(boss => boss.active && boss.update(time, delta));
    }
}
