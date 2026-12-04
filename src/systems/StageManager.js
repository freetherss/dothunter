import Phaser from 'phaser';
import { stageConfig, monsterStats, bossStats, weaponStats } from '../config/gameConfig.js';
import { generateRandomBoss, getModuleLabels } from './BossModules.js';
import Enemy from '../sprites/Enemy.js';
import Boss from '../sprites/Boss.js';

/**
 * 스테이지 진행, 타이머, 몬스터/보스 스폰을 관리하는 매니저
 */
export default class StageManager {
    constructor(scene) {
        this.scene = scene;
        this.currentStage = 1;
        this.subStage = 1;
        this.stageKills = 0;
        this.stageTimer = 0;
        this.isBossStage = false;
        this.stageTimerEvent = null;
        this.monsterSpawnTimerEvent = null;
    }

    getStageConfig(stageNumber) {
        if (stageConfig[stageNumber]) {
            return stageConfig[stageNumber];
        }
        // 스테이지 6 이상: 기존 1~5 테마의 배경, 몬스터, 보스를 무작위로 섞는 무한 랜덤 스테이지
        const bgKeys = ['bg_grass', 'bg_beach', 'bg_lava', 'game_bg', 'bg_diamond'];
        const allMonsters = Object.keys(monsterStats);
        const allBosses = Object.keys(bossStats);
        const hpScale = 1 + (stageNumber - 5) * 0.25;

        return {
            themeName: `무한 랜덤 ${stageNumber}`,
            bgKey: Phaser.Utils.Array.GetRandom(bgKeys),
            killTarget: 200 + (stageNumber - 5) * 35,
            timeLimit: 200,
            monsterSpawnRate: Math.max(360, 500 - (stageNumber - 5) * 25),
            spawnBatch: Math.min(12, 7 + (stageNumber - 5)),
            monsterTypes: Phaser.Utils.Array.Shuffle([...allMonsters]).slice(0, Phaser.Math.Between(3, 5)),
            bossKey: Phaser.Utils.Array.GetRandom(allBosses),
            hpMultiplier: hpScale
        };
    }

    startStage(stageNumber, subStage = 1) {
        const scene = this.scene;
        this.currentStage = stageNumber;
        this.subStage = subStage;
        this.stageKills = 0;
        this.isBossStage = false;

        // 서브 스테이지 1일 때만 메인 스테이지 설정(배경 포함)을 새로 가져옴 -> 한 스테이지당 배경 1개 유지
        if (subStage === 1 || !this.activeConfig) {
            this.activeConfig = this.getStageConfig(stageNumber);
            if (scene.bgImage && this.activeConfig.bgKey) {
                scene.bgImage.setTexture(this.activeConfig.bgKey);
            }
        }

        const config = this.activeConfig;
        this.currentKillTarget = config.killTarget + (subStage - 1) * 20;
        this.stageTimer = config.timeLimit;
        this.clearTimers();

        this.stageTimerEvent = scene.time.addEvent({
            delay: 1000,
            callback: () => {
                this.stageTimer--;
                this.syncUI();
                if (this.stageTimer <= 0) {
                    this.handleStageTimeUp();
                }
            },
            loop: true
        });

        const spawnRate = Math.max(350, config.monsterSpawnRate - (subStage - 1) * 50);
        this.monsterSpawnTimerEvent = scene.time.addEvent({
            delay: spawnRate,
            callback: () => this.spawnEnemy(),
            loop: true
        });

        this.syncUI();
    }

    spawnEnemy() {
        const scene = this.scene;
        if (scene.gameOver || this.isBossStage) return;

        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        if (!config) return;

        const batchCount = (config.spawnBatch || 3) + Math.max(0, this.subStage - 1);
        const cam = scene.cameras.main;
        const subHpMult = 1 + Math.max(0, this.subStage - 1) * 0.28;
        const hpMult = (config.hpMultiplier || 1) * subHpMult;

        for (let i = 0; i < batchCount; i++) {
            if (scene.enemies.getLength() >= scene.enemies.maxSize) break;

            const monsterKey = Phaser.Utils.Array.GetRandom(config.monsterTypes);
            const baseStats = monsterStats[monsterKey] || { hp: 1, score: 10, moveSpeed: 100, aiType: 'chase' };
            const stats = { ...baseStats, hp: Math.ceil(baseStats.hp * hpMult) };

            const side = Phaser.Math.Between(0, 3);
            let x, y;
            if (side === 0) { x = Phaser.Math.Between(0, cam.width); y = -Phaser.Math.Between(20, 60); }
            else if (side === 1) { x = cam.width + Phaser.Math.Between(20, 60); y = Phaser.Math.Between(0, cam.height); }
            else if (side === 2) { x = Phaser.Math.Between(0, cam.width); y = cam.height + Phaser.Math.Between(20, 60); }
            else { x = -Phaser.Math.Between(20, 60); y = Phaser.Math.Between(0, cam.height); }

            const enemy = new Enemy(scene, x, y, monsterKey, stats);
            scene.enemies.add(enemy);
        }
    }

    onEnemyKilled() {
        if (this.isBossStage) return;
        this.stageKills++;
        if (this.stageKills > 0 && this.stageKills % 45 === 0) {
            this.spawnGoldenMimic();
        }
        this.syncUI();
        this.checkStageCompletion();
    }

    /**
     * 보스전 적정 전투 시간(28~45초) 보장을 위해 현재 플레이어의 실제 추정 DPS를 계산합니다.
     */
    estimatePlayerDps() {
        const scene = this.scene;
        const rawWeapon = scene.fixedWeapon || scene.weaponInventory?.[0] || 'gun';
        const isProc = typeof rawWeapon === 'object' && rawWeapon.isProcedural;
        const weapon = (!isProc && typeof rawWeapon === 'object' && rawWeapon.key) ? rawWeapon.key : rawWeapon;

        const baseDmg = isProc ? (rawWeapon.damage || 24) : (weaponStats[weapon]?.damage || 24);
        const baseCd = isProc ? (rawWeapon.cooldown || 260) : (weaponStats[weapon]?.cooldown || 300);
        const effCdMs = Math.max(60, baseCd * (scene.upgradeSystem?.cooldownMultiplier ?? 1));

        const dmgMult = scene.upgradeSystem?.damageMultiplier ?? 1;
        const critChance = scene.critChance ?? 0.12;
        const critMult = scene.critMultiplier ?? 2.0;
        const critFactor = 1 + critChance * (critMult - 1);

        let projFactor = 1.0;
        if (isProc) {
            const stacks = weapon.traitStacks || {};
            if (stacks.chaosSpread >= 2) projFactor = 3.2;
            else if (stacks.chaosSpread === 1 || weapon.baseForm === 'spread') projFactor = 2.2;
            else if (weapon.baseForm === 'orbit') projFactor = 1.8;

            const extraTraitFactor = 1 + Math.min(1.0, (weapon.traits?.length || 0) * 0.14);
            projFactor *= extraTraitFactor;
        } else if (weapon === 'shotgun' || weapon === 'railgun_scatter') {
            projFactor = 2.0;
        } else if (weapon === 'shuriken' || weapon === 'dagger' || weapon === 'gunblade') {
            projFactor = 1.5;
        }

        const shotsPerSec = 1000 / effCdMs;
        return baseDmg * dmgMult * critFactor * projFactor * shotsPerSec;
    }

    spawnGoldenMimic() {
        const scene = this.scene;
        if (scene.gameOver || this.isBossStage) return;

        const cam = scene.cameras.main;
        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        const hpMult = config?.hpMultiplier || 1;
        const stats = {
            hp: Math.ceil(130 * hpMult),
            score: 250,
            moveSpeed: 125,
            aiType: 'chase',
            scale: 1.65
        };

        const side = Phaser.Math.Between(0, 1);
        const x = side === 0 ? 30 : cam.width - 30;
        const y = Phaser.Math.Between(80, cam.height - 80);

        const mimic = new Enemy(scene, x, y, 'mimic-chest', stats);
        mimic.setTint(0xffd700);
        mimic.isGoldenMimic = true;
        scene.enemies.add(mimic);

        const aura = scene.add.circle(x, y, 28, 0xffd700, 0.32).setStrokeStyle(2, 0xffff88, 0.9).setDepth(1);
        const syncEvt = scene.time.addEvent({
            delay: 16,
            loop: true,
            callback: () => {
                if (!mimic.active) {
                    aura.destroy();
                    syncEvt.remove();
                    return;
                }
                aura.setPosition(mimic.x, mimic.y);
            }
        });
        mimic.once('destroy', () => {
            if (aura.active) aura.destroy();
            syncEvt.remove();
        });

        scene.soundManager?.playFanfare();
        scene.showCenterToast?.('★ 황금 미믹 출현! 처치 시 무기 3개 잭팟! ★', '#ffd700');
    }

    checkStageCompletion() {
        if (this.stageKills >= (this.currentKillTarget || 10)) {
            this.advanceSubStage();
        }
    }

    advanceSubStage() {
        const scene = this.scene;
        this.clearTimers();
        scene.enemies.clear(true, true);
        scene.clearItemDrops();

        if (this.subStage < 4) {
            this.startStage(this.currentStage, this.subStage + 1);
        } else {
            this.subStage = 5;
            this.startBossStage();
        }
    }

    onBossKilled(bossX = null, bossY = null) {
        const scene = this.scene;
        this.clearTimers();
        scene.bossBullets.clear(true, true);
        scene.uiManager.showBossHealthBar(false);

        const dropX = bossX ?? scene.player?.x ?? scene.cameras.main.width / 2;
        const dropY = bossY ?? scene.player?.y ?? scene.cameras.main.height / 2;
        scene.spawnJackpotWeaponBurst?.(dropX, dropY, 3, true);
        scene.soundManager?.playJackpot();
        scene.cameras.main.shake(220, 0.012);

        const toast = scene.add.text(scene.cameras.main.width / 2, scene.cameras.main.height / 2 - 60,
            `STAGE ${this.currentStage} CLEAR! (보스 잭팟 드랍!)`,
            { fontSize: '30px', fill: '#00ff88', fontStyle: 'bold', backgroundColor: '#111111', padding: { x: 16, y: 8 } }
        ).setOrigin(0.5).setDepth(20);

        scene.time.delayedCall(3200, () => {
            toast.destroy();
            if (!scene.gameOver) {
                this.startStage(this.currentStage + 1, 1);
            }
        });
    }

    startBossStage() {
        const scene = this.scene;
        this.isBossStage = true;
        this.clearTimers();
        scene.enemies.clear(true, true);

        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        this.stageTimer = 300;

        this.stageTimerEvent = scene.time.addEvent({
            delay: 1000,
            callback: () => {
                this.stageTimer--;
                this.syncUI();
                if (this.stageTimer <= 0) {
                    this.handleStageTimeUp();
                }
            },
            loop: true
        });

        let bossData;
        if (typeof this.currentStage === 'number' && this.currentStage >= 6) {
            bossData = generateRandomBoss(this.currentStage);
        } else {
            const bossKey = config.bossKey || 'boss1';
            const baseBoss = bossStats[bossKey] || {
                name: '보스',
                frame: 0,
                hp: 1800,
                score: 1000,
                moveSpeed: 110,
                modules: ['charge_dash', 'ring_burst']
            };
            const hpMult = config.hpMultiplier || 1;
            bossData = { ...baseBoss, hp: Math.ceil(baseBoss.hp * hpMult) };
        }

        // 플레이어 현재 추정 DPS 기반 동적 보스 HP 보정 (일반 빌드 30~40초, 초고화력 빌드도 최소 20초+ 보장)
        const targetSecondsMap = { 1: 28, 2: 32, 3: 35, 4: 38, 5: 42 };
        const targetSec = typeof this.currentStage === 'number'
            ? (targetSecondsMap[this.currentStage] || 45)
            : 30;
        const estimatedDps = this.estimatePlayerDps();
        const dynamicHp = Math.round(estimatedDps * targetSec * 1.25);
        bossData = {
            ...bossData,
            hp: Math.max(bossData.hp, dynamicHp)
        };

        const boss = new Boss(scene, scene.cameras.main.width / 2, 110, 'boss_sprites', bossData);
        scene.bossGroup.add(boss);

        const modText = getModuleLabels(boss.modules).join(' · ');
        scene.showCenterToast?.(`★ BOSS: ${boss.bossName} [${modText}] ★`, boss.isRandomCombo ? '#ff66ff' : '#ff5555');
        scene.uiManager.updateBossHealthBar(boss);
        this.syncUI();
    }

    handleStageTimeUp() {
        this.clearTimers();
        this.scene.endGame('lose');
    }

    clearTimers() {
        if (this.stageTimerEvent) {
            this.stageTimerEvent.remove(false);
            this.stageTimerEvent = null;
        }
        if (this.monsterSpawnTimerEvent) {
            this.monsterSpawnTimerEvent.remove(false);
            this.monsterSpawnTimerEvent = null;
        }
    }

    syncUI() {
        this.scene.uiManager.updateStageUI({
            currentStage: this.currentStage,
            subStage: this.subStage,
            stageKills: this.stageKills,
            killTarget: this.currentKillTarget || 10,
            stageTimer: this.stageTimer,
            isBossStage: this.isBossStage,
            themeName: this.activeConfig?.themeName || ''
        });
    }
}
