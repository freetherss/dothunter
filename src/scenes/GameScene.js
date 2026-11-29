import Phaser from 'phaser';
import StartScene from './StartScene.js';
import Boss from '../sprites/Boss.js';
import { itemMap, weaponStats, monsterStats, bossStats, stageConfig } from '../config/gameConfig.js';

export default class GameScene extends Phaser.Scene { // Renamed from TestScene
    constructor() {
        super('GameScene'); // Changed key
    }

    preload() {
        // Load background
        this.load.image('game_bg', 'assets/images/background_800x600.png');

        // Load player image
        this.load.image('player_image', 'assets/images/player_128x128.png'); // Using 128x128 image
        // Load monster images
        this.load.image('monster1_image', 'assets/images/monster1_128x128.png');
        this.load.image('monster2_image', 'assets/images/monster2_128x128.png');
        this.load.image('monster3_image', 'assets/images/monster3_128x128.png');
        this.load.image('monster4_image', 'assets/images/monster4_128x128.png');
        
        // Load boss spritesheet
        this.load.spritesheet('boss_sprites', 'assets/images/boss.png', { frameWidth: 528, frameHeight: 496 });

        // Load effect images
        this.load.image('bullet_effect', 'assets/images/E_gun01.png');
        this.load.image('sword_effect', 'assets/images/E_sword01.png');
        this.load.image('missile_effect', 'assets/images/E_staf01.png');
        this.load.image('boss_bullet_effect', 'assets/images/E_staf01.png');

        // Create reusable textures (only 'sword' is used for visual effect)
        // This 'sword' is a placeholder. It will be replaced.
        this.add.graphics().fillStyle(0xcccccc).fillRect(0, 0, 48, 32).generateTexture('sword', 48, 32).destroy();
        // Removed procedural bullet and magic_missile
        
        // Load item spritesheet
        this.load.spritesheet('item_sprites', 'assets/images/items.png', { frameWidth: 512, frameHeight: 512 });
        
        // Enemy Texture (now loaded from image)
        // this.add.graphics().fillStyle(0xff0000).fillRect(0, 0, 32, 32).generateTexture('enemy', 32, 32).destroy();
    }

    create(data) {
        // --- Assign configs to 'this' context ---
        this.itemMap = itemMap;
        this.weaponStats = weaponStats;
        this.monsterStats = monsterStats;
        this.bossStats = bossStats;
        this.stageConfig = stageConfig;

        // --- Background Setup ---
        this.add.image(0, 0, 'game_bg').setOrigin(0, 0).setDepth(-1);

        // --- Game State ---
        this.gameOver = false;
        this.score = 0;

        // --- Player Setup ---
        this.player = this.physics.add.sprite(this.cameras.main.width / 2, this.cameras.main.height / 2, 'player_image').setOrigin(0.5, 0.5);
        // this.player.setScale(4); // No longer needed as image is already 128x128
        this.player.body.setSize(64, 64).setOffset(32, 32); // Set body to 64x64 and offset for 128x128 sprite
        this.player.body.setCollideWorldBounds(true);
        
        this.playerSpeed = 200;
        this.player.maxHealth = 100;
        this.player.health = this.player.maxHealth;
        this.player.isInvincible = false;
        this.player.isBeingKnockedBack = false;
        this.player.lastDirection = new Phaser.Math.Vector2(1, 0);
        this.player.currentWeapon = 'gun'; // Start with a gun

        // --- Monster Setup ---
        // Removed local definition of monsterStats
        this.monsterKeys = Object.keys(monsterStats); // Use imported monsterStats

        // --- Groups Setup ---
        this.bullets = this.physics.add.group({ defaultKey: 'bullet_effect', maxSize: 30 });
        this.missiles = this.physics.add.group({ defaultKey: 'missile_effect', maxSize: 10 });
        this.bossBullets = this.physics.add.group({ defaultKey: 'boss_bullet_effect', maxSize: 50 });
        this.itemDrops = this.physics.add.group(); // Renamed from weaponDrops
        this.enemies = this.physics.add.group({
            // defaultKey is no longer as useful since we're choosing randomly
            maxSize: 20
        });
        this.bossGroup = this.physics.add.group();

        // --- UI Setup ---
        this.healthBarBg = this.add.graphics().fillStyle(0x808080, 1).fillRect(10, 10, 200, 20);
        this.healthBar = this.add.graphics();
        this.updateHealthBar();

        this.weaponIconUI = this.add.sprite(220, 26, 'item_sprites', itemMap[this.player.currentWeapon].frame).setOrigin(0, 0.5).setScale(0.0625); // 32 / 512
        
        this.scoreText = this.add.text(this.cameras.main.width - 10, 10, `Score: ${this.score}`, { fontSize: '20px', fill: '#fff' }).setOrigin(1, 0);
        
        // --- Stage UI Elements ---
        this.stageText = this.add.text(10, 40, 'Stage: 1', { fontSize: '20px', fill: '#fff' });
        this.killsText = this.add.text(10, 60, 'Kills: 0/10', { fontSize: '20px', fill: '#fff' });
        this.timerText = this.add.text(10, 80, 'Time: 00:00', { fontSize: '20px', fill: '#fff' });

        // --- Boss UI ---
        const bossHealthBarX = this.cameras.main.width / 2 - 150;
        this.bossHealthBarBg = this.add.graphics().fillStyle(0x808080, 1).fillRect(bossHealthBarX, 20, 300, 20).setVisible(false);
        this.bossHealthBar = this.add.graphics().setVisible(false);

        // --- Stage State ---
        this.currentStage = 1;
        this.stageKills = 0;
        this.stageTimer = 0; // In seconds
        this.isBossStage = false;
        this.stageTimerEvent = null;
        this.monsterSpawnTimerEvent = null;

        // --- Input Setup ---
        this.keys = this.input.keyboard.addKeys('W,A,S,D');
        this.input.on('pointerdown', this.performAttack, this);
        this.lastAttackTime = 0;

        // 1. 일반 몬스터: 기존대로 collider 유지
        this.physics.add.collider(this.bullets, this.enemies, (projectile, enemy) => {
            this.handleDamage(enemy, this.weaponStats.gun.damage);
            projectile.destroy();
        }, null, this);
        this.physics.add.overlap(this.bullets, this.bossGroup, (projectile, boss) => {
            this.handleDamage(boss, this.weaponStats.gun.damage);
            projectile.destroy();
        }, null, this);
        this.physics.add.collider(this.missiles, this.enemies, (projectile, enemy) => {
            this.handleDamage(enemy, this.weaponStats.magic.damage);
            projectile.destroy();
        }, null, this);
        this.physics.add.overlap(this.missiles, this.bossGroup, (projectile, boss) => {
            this.handleDamage(boss, this.weaponStats.magic.damage);
            projectile.destroy();
        }, null, this);
        this.physics.add.collider(this.player, this.enemies, this.handlePlayerEnemyCollision, this.canCollidePlayerEnemy, this);
        this.physics.add.overlap(this.player, this.bossGroup, this.handlePlayerEnemyCollision, this.canCollidePlayerEnemy, this);

        // 2. 보스 탄막: 충돌 시 데미지 부여
        this.physics.add.collider(this.player, this.bossBullets, (player, bullet) => {
            bullet.destroy();
            this.handlePlayerDamage(10); // 탄막 데미지 고정 10
        }, null, this);

        this.physics.add.overlap(this.player, this.itemDrops, this.handlePlayerPickupItem, null, this);
        
        // --- Timed Events ---
        // These will be managed by the stage system

        // Check for dev mode stage start from data or URL
        const startStageFromData = data ? data.startStage : null;
        let finalStartStage = null;

        if (startStageFromData) {
            finalStartStage = startStageFromData;
        } else {
            const urlParams = new URLSearchParams(window.location.search);
            finalStartStage = urlParams.get('stage');
        }

        if (finalStartStage === 'boss') {
            this.currentStage = 'boss';
            this.updateStageUI();
            this.startBossStage();
        } else if (finalStartStage && !isNaN(parseInt(finalStartStage, 10))) {
            this.startGame(parseInt(finalStartStage, 10));
        } else {
            this.startGame(1); // Default start
        }
    }

    clearItemDrops() { // Renamed from clearWeaponDrops
        // The 'true, true' arguments mean to remove from scene and destroy the game object.
        this.itemDrops.clear(true, true);
    }

    updateStageUI() {
        const currentStageConfig = this.stageConfig[this.currentStage];
        const minutes = Math.floor(this.stageTimer / 60);
        const seconds = this.stageTimer % 60;
        const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

        this.stageText.setText(`Stage: ${this.currentStage}`);
        this.killsText.setText(`Kills: ${this.stageKills}/${currentStageConfig.killTarget}`);
        this.timerText.setText(`Time: ${formattedTime}`);
    }

    // --- Stage Management Methods ---
    startGame(stageNumber) {
        this.currentStage = stageNumber;
        this.stageKills = 0;
        this.isBossStage = false; // Reset boss stage flag

        // Hide boss health bar
        this.bossHealthBarBg.setVisible(false);
        this.bossHealthBar.setVisible(false);

        const currentStageConfig = this.stageConfig[this.currentStage];
        this.stageTimer = currentStageConfig.timeLimit; // Set initial timer

        // Clear existing game objects
        this.enemies.clear(true, true);
        this.bullets.clear(true, true);
        this.missiles.clear(true, true);
        this.itemDrops.clear(true, true);

        // Stop existing timers
        if (this.monsterSpawnTimerEvent) this.monsterSpawnTimerEvent.destroy();
        if (this.stageTimerEvent) this.stageTimerEvent.destroy();

        // Start monster spawning for the current stage
        this.monsterSpawnTimerEvent = this.time.addEvent({
            delay: currentStageConfig.monsterSpawnRate,
            callback: this.spawnEnemy,
            callbackScope: this,
            loop: true
        });

        // Start stage timer
        this.stageTimerEvent = this.time.addEvent({
            delay: 1000, // 1 second
            callback: this.handleStageTimeUp,
            callbackScope: this,
            loop: true
        });

        this.updateStageUI();
    }

    checkStageCompletion() {
        const currentStageConfig = this.stageConfig[this.currentStage];
        if (this.stageKills >= currentStageConfig.killTarget && this.stageTimer > 0) {
            this.advanceStage();
        }
    }

    advanceStage() {
        // Stop current stage timers
        if (this.monsterSpawnTimerEvent) this.monsterSpawnTimerEvent.destroy();
        if (this.stageTimerEvent) this.stageTimerEvent.destroy();

        // Clear remaining enemies, projectiles, drops
        this.enemies.clear(true, true);
        this.bullets.clear(true, true);
        this.missiles.clear(true, true);
        this.itemDrops.clear(true, true);

        this.currentStage++;
        if (this.currentStage > 3) { // After stage 3, go to boss stage
            this.startBossStage();
        } else {
            this.startGame(this.currentStage);
        }
    }

    startBossStage() {
        this.isBossStage = true;
        this.stageText.setText('Stage: BOSS');
        this.killsText.setText(''); // Hide kills text
        this.timerText.setText('');   // Hide timer text

        const centerX = this.cameras.main.width / 2;
        
        // Spawn the first boss from config
        const bossKey = this.stageConfig['boss'].monsterTypes[0]; // This will be 'boss1'
        const bossData = this.bossStats[bossKey];
        const boss = new Boss(this, centerX, 150, 'boss_sprites', bossData);

        this.bossGroup.add(boss);
        boss.setScale(0.3);
        boss.body.setSize(boss.width * 0.5, boss.height * 0.6).setOffset(boss.width * 0.25, boss.height * 0.2);

        // Show and update boss health bar
        this.bossHealthBarBg.setVisible(true);
        this.bossHealthBar.setVisible(true);
        this.updateBossHealthBar();
    }

    handleStageTimeUp() {
        this.stageTimer--;
        this.updateStageUI();

        const currentStageConfig = this.stageConfig[this.currentStage];
        if (this.stageTimer <= 0) {
            this.stageTimerEvent.destroy(); // Stop the timer event
            if (this.stageKills < currentStageConfig.killTarget) {
                this.endGame('lose'); // Game over if time runs out and kill target not met
            } else {
                this.advanceStage(); // Advance if target met just as time ran out
            }
        }
    }
    
    spawnEnemy() {
        const x = Math.random() < 0.5 ? 0 : this.cameras.main.width;
        const y = Math.random() * this.cameras.main.height;
        
        // Get current stage config
        const currentStageConfig = this.stageConfig[this.currentStage];

        // Randomly select a monster from the current stage's types
        const randomMonsterKey = Phaser.Math.RND.pick(currentStageConfig.monsterTypes);
        const monsterStat = this.monsterStats[randomMonsterKey];
        
        const enemy = this.enemies.get();
        if (enemy) {
            enemy.setTexture(randomMonsterKey);
            enemy.setPosition(x, y);
            
            enemy.clearTint();
            // Set stats as direct properties
            enemy.hp = monsterStat.hp;
            enemy.score = monsterStat.score;
            enemy.isHit = false;
            
            enemy.setActive(true).setVisible(true).setScale(0.5).body.setSize(32, 32).setOffset(48, 48);
        }
    }
    
    canCollidePlayerEnemy(player, enemy) { return !player.isInvincible; }

    handleDamage(entity, damage) {
        if (!entity.active || entity.isHit) return;

        // Check if the entity is a boss by checking for takeDamage method
        if (typeof entity.takeDamage === 'function') {
            entity.takeDamage(damage);
            this.updateBossHealthBar();
            // Flash red for boss
            entity.setTint(0xff0000);
            entity.isHit = true;
            this.time.delayedCall(100, () => {
                if (entity.active) {
                    entity.clearTint();
                    entity.isHit = false;
                }
            });

            if (entity.hp <= 0) {
                this.endGame('win'); // Win the game if boss is defeated
            }
            return;
        }
        
        // Existing enemy damage logic
        entity.hp -= damage;

        entity.setTint(0xff0000);
        entity.isHit = true;
        entity.isStunned = true; // Stun the enemy
        this.time.delayedCall(100, () => {
            if (entity.active) {
                entity.clearTint();
                entity.isHit = false;
                entity.isStunned = false; // Unstun the enemy
            }
        });

        if (entity.hp <= 0) {
            this.enemies.killAndHide(entity);
            
            this.stageKills++; // Increment stage kills
            const scoreValue = entity.score || 10;
            this.score += scoreValue;
            this.scoreText.setText(`Score: ${this.score}`);

            if (this.isBossStage) return; // No item drops during boss stage

            if (Math.random() < 0.2) {
                this.dropItem(entity.x, entity.y, 'potion');
            } else {
                const weaponType = Phaser.Math.RND.pick(['gun', 'sword', 'magic']);
                this.dropItem(entity.x, entity.y, weaponType);
            }
        }
    }
    
    dropItem(x, y, itemKey) {
        const itemInfo = this.itemMap[itemKey];
        if (!itemInfo) return;

        const drop = this.itemDrops.create(x, y, 'item_sprites', itemInfo.frame);
        if (drop) {
            drop.setData('itemKey', itemKey);
            drop.setData('itemType', itemInfo.type);
            drop.setScale(0.075); // ~38px
            drop.body.setSize(drop.width * drop.scaleX, drop.height * drop.scaleY);
        }
    }

    handlePlayerPickupItem(player, drop) {
        const itemKey = drop.getData('itemKey');
        const itemType = drop.getData('itemType');

        if (itemType === 'weapon') {
            this.player.currentWeapon = itemKey;
            this.weaponIconUI.setFrame(this.itemMap[itemKey].frame); // Update UI icon
            console.log(`Weapon changed to: ${itemKey}`);
        } else if (itemType === 'heal') {
            // Heal the player, but not beyond max health
            this.player.health = Math.min(this.player.maxHealth, this.player.health + 25); // Heal for 25
            this.updateHealthBar();
            console.log(`Healed! Current health: ${this.player.health}`);
        }
        
        drop.destroy();
    }

    handlePlayerDamage(damage) {
        if (this.player.isInvincible) return;

        this.player.health -= damage;
        this.updateHealthBar();
        if (this.player.health <= 0) {
            this.player.setActive(false).setVisible(false);
            this.endGame();
            return;
        }

        // Apply player knockback and invincibility
        this.player.isInvincible = true;
        this.tweens.add({ targets: this.player, alpha: 0.5, ease: 'Cubic.easeOut', duration: 150, repeat: 3, yoyo: true, onComplete: () => { this.player.alpha = 1; } });
        this.time.delayedCall(1200, () => { this.player.isInvincible = false; this.player.alpha = 1; });
    }

    handlePlayerEnemyCollision(player, enemy) {
        if (enemy.active) {
            this.handlePlayerDamage(10);
            
            // Apply knockback
            player.isBeingKnockedBack = true;
            const knockbackDirection = new Phaser.Math.Vector2(player.x - enemy.x, player.y - enemy.y).normalize();
            player.body.setVelocity(knockbackDirection.x * 150, knockbackDirection.y * 150);
            this.time.delayedCall(150, () => { player.isBeingKnockedBack = false; });
        }
    }
    
    performAttack(pointer) {
        if (this.player.currentWeapon === 'gun') {
            this.fireBullet(pointer);
        } else if (this.player.currentWeapon === 'sword') {
            this.swingSword(pointer);
        } else if (this.player.currentWeapon === 'magic') {
            this.fireHomingMissile();
        }
    }

    fireHomingMissile() {
        if (!this.player.active || this.time.now < this.lastAttackTime + 700) return; // 700ms cooldown for magic
        this.lastAttackTime = this.time.now;

        let closestEnemy = null;
        let minDistance = Infinity;

        // Homing missile target selection for boss stage
        if (this.isBossStage) {
            const boss = this.bossGroup.getFirstAlive();
            if (boss) {
                closestEnemy = boss;
            }
        } else {
            this.enemies.getChildren().forEach(enemy => {
                if (enemy.active) {
                    const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y);
                    if (distance < minDistance) {
                        minDistance = distance;
                        closestEnemy = enemy;
                    }
                }
            });
        }

        if (closestEnemy) {
            const missile = this.missiles.get(this.player.x, this.player.y, 'missile_effect'); // Use new effect image
            if (missile) {
                missile.setActive(true).setVisible(true).setOrigin(0.5, 0.5);
                missile.setScale(0.1); // Scale down to about 22x20
                missile.body.setSize(missile.width * missile.scaleX, missile.height * missile.scaleY);

                missile.setData('target', closestEnemy);
                missile.setData('homing', true); // Flag to indicate it should be updated
            }
        }
    }

    fireBullet(pointer) {
        if (!this.player.active || this.time.now < this.lastAttackTime + 200) return;
        this.lastAttackTime = this.time.now;
        const bullet = this.bullets.get(this.player.x, this.player.y, 'bullet_effect'); // Use new effect image
        if (bullet) {
            bullet.setActive(true).setVisible(true).setOrigin(0.5, 0.5);
            bullet.setScale(0.1); // Scale down to about 39.5x24.6
            // Set body size based on scaled image
            bullet.body.setSize(bullet.width * bullet.scaleX, bullet.height * bullet.scaleY);
            
            // Calculate direction and set rotation
            const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, pointer.x, pointer.y);
            bullet.rotation = angle; // Image faces right, so set directly
            
            this.physics.moveTo(bullet, pointer.x, pointer.y, 500);
        }
    }

    swingSword(pointer) {
        if (!this.player.active || this.time.now < this.lastAttackTime + 500) return;
        this.lastAttackTime = this.time.now;

        const playerCenterX = this.player.x;
        const playerCenterY = this.player.y;

        const attackDirection = new Phaser.Math.Vector2(pointer.x - playerCenterX, pointer.y - playerCenterY).normalize();

        // Use the new sword effect image
        const visualSword = this.add.sprite(playerCenterX, playerCenterY, 'sword_effect');
        visualSword.setOrigin(0.5, 0.5);
        visualSword.setScale(0.1); // Scale down to about 40x32
        visualSword.rotation = attackDirection.angle();

        // Offset the visual sword from the player's center to simulate a swing
        const visualOffset = 64 * 0.5; // Half of player's sprite, scaled down
        visualSword.x += (attackDirection.x * visualOffset);
        visualSword.y += (attackDirection.y * visualOffset);

        this.time.delayedCall(150, () => { visualSword.destroy(); });

        let hitbox = new Phaser.Geom.Rectangle(0, 0, 0, 0);
        
        // Threshold to distinguish between cardinal and diagonal
        const diagonalThreshold = 0.707; // cos(45 degrees) is approx 0.707
        const cardinalOffset = 64; // Distance for cardinal attacks from player center
        const diagonalOffset = 45; // Distance for diagonal attacks from player center

        // Determine target center for the hitbox
        let hitboxTargetCenterX = playerCenterX;
        let hitboxTargetCenterY = playerCenterY;

        if (Math.abs(attackDirection.x) > diagonalThreshold && Math.abs(attackDirection.y) < (1 - diagonalThreshold)) { // Strongly Horizontal
            hitbox.setSize(64, 48); // Wide
            hitboxTargetCenterX = playerCenterX + (attackDirection.x > 0 ? cardinalOffset : -cardinalOffset);
            hitboxTargetCenterY = playerCenterY;
        } else if (Math.abs(attackDirection.y) > diagonalThreshold && Math.abs(attackDirection.x) < (1 - diagonalThreshold)) { // Strongly Vertical
            hitbox.setSize(48, 64); // Tall
            hitboxTargetCenterX = playerCenterX;
            hitboxTargetCenterY = playerCenterY + (attackDirection.y > 0 ? cardinalOffset : -cardinalOffset);
        } else { // Diagonal (both x and y components are significant)
            hitbox.setSize(64, 64); // Square hitbox for diagonals
            hitboxTargetCenterX = playerCenterX + (attackDirection.x * diagonalOffset);
            hitboxTargetCenterY = playerCenterY + (attackDirection.y * diagonalOffset);
        }

        // Set hitbox position based on calculated target center
        hitbox.x = hitboxTargetCenterX - (hitbox.width / 2);
        hitbox.y = hitboxTargetCenterY - (hitbox.height / 2);
        
        this.enemies.getChildren().forEach(enemy => {
            if (enemy.active) {
                const enemyHitboxGeom = new Phaser.Geom.Rectangle(enemy.body.x, enemy.body.y, enemy.body.width, enemy.body.height);

                if (Phaser.Geom.Intersects.RectangleToRectangle(hitbox, enemyHitboxGeom)) {
                    this.handleDamage(enemy, weaponStats.sword.damage);
                }
            }
        });

        // Check for boss collision
        this.bossGroup.getChildren().forEach(boss => {
            if (boss.active) {
                const bossHitboxGeom = new Phaser.Geom.Rectangle(boss.body.x, boss.body.y, boss.body.width, boss.body.height);
                if (Phaser.Geom.Intersects.RectangleToRectangle(hitbox, bossHitboxGeom)) {
                    this.handleDamage(boss, weaponStats.sword.damage);
                }
            }
        });

        // Removed debugGraphics: No longer drawing green rectangle
    }

    updateBossHealthBar() {
        const boss = this.bossGroup.getFirstAlive();
        if (!boss) {
            this.bossHealthBar.clear();
            return;
        }
        
        const fullWidth = 300;
        const x = this.cameras.main.width / 2 - 150;
        const y = 20;
        const width = fullWidth * (boss.hp / boss.maxHealth);

        this.bossHealthBar.clear();
        this.bossHealthBar.fillStyle(0xff0000, 1).fillRect(x, y, width, 20);
    }

    updateHealthBar() {
        this.healthBar.clear();
        this.healthBar.fillStyle(0x00ff00, 1).fillRect(10, 10, 200 * (this.player.health / this.player.maxHealth), 20);
    }

    endGame(result = 'lose') { // Added result parameter
        this.gameOver = true;
        this.time.removeAllEvents();
        this.physics.pause();

        this.player.setVisible(false);
        this.enemies.getChildren().forEach(enemy => enemy.setVisible(false).body.stop());
        this.bossGroup.getChildren().forEach(boss => boss.setVisible(false).body.stop());
        this.bullets.getChildren().forEach(bullet => bullet.setVisible(false).body.stop());
        this.bossBullets.getChildren().forEach(bullet => bullet.setVisible(false).body.stop());
        this.missiles.getChildren().forEach(missile => missile.setVisible(false).body.stop());
        this.itemDrops.getChildren().forEach(drop => drop.setVisible(false).body.stop());

        // Hide boss UI
        this.bossHealthBarBg.setVisible(false);
        this.bossHealthBar.setVisible(false);

        const centerX = this.cameras.main.width / 2;
        const centerY = this.cameras.main.height / 2;

        let gameOverText = 'GAME OVER';
        let fillColor = '#ff0000'; // Red for lose
        if (result === 'win') {
            gameOverText = 'YOU WIN!';
            fillColor = '#00ff00'; // Green for win
        }

        this.add.text(centerX, centerY - 50, gameOverText, { fontSize: '48px', fill: fillColor }).setOrigin(0.5);
        this.add.text(centerX, centerY, `Final Score: ${this.score}`, { fontSize: '24px', fill: '#fff' }).setOrigin(0.5);

        const restartButton = this.add.text(centerX, centerY + 50, 'RESTART', { fontSize: '32px', fill: '#0f0' }).setOrigin(0.5).setInteractive();
        restartButton.on('pointerdown', () => { this.scene.start('GameScene', { startStage: 1 }); });
    }

    update(time, delta) {
        if (this.gameOver) return;
        if (!this.player.active) {
            this.enemies.getChildren().forEach(enemy => enemy.body.setVelocity(0));
            return;
        }

        if (!this.player.isBeingKnockedBack) {
            this.player.body.setVelocity(0);
            let velocityX = 0;
            let velocityY = 0;
            if (this.keys.W.isDown) { velocityY = -1; }
            if (this.keys.S.isDown) { velocityY = 1; }
            if (this.keys.A.isDown) { velocityX = -1; }
            if (this.keys.D.isDown) { velocityX = 1; }

            // Flip player based on horizontal movement
            if (velocityX < 0) {
                this.player.flipX = false; // Moving left, now faces left
            } else if (velocityX > 0) {
                this.player.flipX = true; // Moving right, now faces right
            }

            const moveVector = new Phaser.Math.Vector2(velocityX, velocityY).normalize().scale(this.playerSpeed);
            this.player.body.setVelocity(moveVector.x, moveVector.y);

            if (moveVector.length() > 0) {
                this.player.lastDirection.set(moveVector.x, moveVector.y).normalize();
            }
        }

        this.enemies.getChildren().forEach(enemy => {
            if (enemy.active && !enemy.isStunned) {
                this.physics.moveToObject(enemy, this.player, 100);

                // Flip enemy based on horizontal movement
                if (enemy.body.velocity.x < 0) {
                    enemy.flipX = true; // Moving left
                } else if (enemy.body.velocity.x > 0) {
                    enemy.flipX = false; // Moving right
                }
            }
        });
        
        this.bossBullets.getChildren().forEach(bullet => {
            if (bullet.active && (bullet.x < 0 || bullet.x > this.cameras.main.width || bullet.y < 0 || bullet.y > this.cameras.main.height)) {
                bullet.destroy();
            }
        });

        this.missiles.getChildren().forEach(missile => {

            if (missile.active) {
                if (missile.x < 0 || missile.x > this.cameras.main.width || missile.y < 0 || missile.y > this.cameras.main.height) {
                    missile.destroy();
                    return;
                }
                const target = missile.getData('target');
                if (target && target.active) {
                    this.physics.moveToObject(missile, target, 250); // Homing speed
                    missile.rotation = missile.body.angle; // Rotate to face direction of movement
                } else {
                    // If target is gone, stop homing and let it fly straight, or just destroy it.
                    // For simplicity, we'll destroy it.
                    missile.destroy();
                }
            }
        });

        // Stage Timer and Completion Check
        if (!this.gameOver && !this.isBossStage) {
            if (this.stageTimerEvent && !this.stageTimerEvent.paused && this.stageTimer > 0) {
                // The timer itself decrements stageTimer and calls updateStageUI, no need to do it here
            } else if (this.stageTimer <= 0 && !this.gameOver) { // If timer reached 0 but not yet game over
                this.handleStageTimeUp();
            }
            this.checkStageCompletion(); // Check kill goal
        }

        // Update bosses
        this.bossGroup.getChildren().forEach(boss => {
            if (boss.active) {
                boss.update(time, delta);
            }
        });
    }
}
