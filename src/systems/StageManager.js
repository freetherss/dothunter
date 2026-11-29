import Phaser from 'phaser';
import { stageConfig, monsterStats, bossStats } from '../config/gameConfig.js';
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
            killTarget: 20 + (stageNumber - 5) * 4,
            timeLimit: 200,
            monsterSpawnRate: Math.max(550, 950 - (stageNumber - 5) * 50),
            monsterTypes: Phaser.Utils.Array.Shuffle([...allMonsters]).slice(0, Phaser.Math.Between(2, 4)),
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
        this.currentKillTarget = config.killTarget + (subStage - 1) * 3;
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

        const spawnRate = Math.max(450, config.monsterSpawnRate - (subStage - 1) * 150);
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
        if (scene.enemies.getLength() >= scene.enemies.maxSize) return;

        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        if (!config) return;

        const monsterKey = Phaser.Utils.Array.GetRandom(config.monsterTypes);
        const baseStats = monsterStats[monsterKey] || { hp: 1, score: 10, moveSpeed: 100, aiType: 'chase' };
        const hpMult = config.hpMultiplier || 1;
        const stats = { ...baseStats, hp: Math.ceil(baseStats.hp * hpMult) };

        const cam = scene.cameras.main;
        const side = Phaser.Math.Between(0, 3);
        let x, y;
        if (side === 0) { x = Phaser.Math.Between(0, cam.width); y = -30; }
        else if (side === 1) { x = cam.width + 30; y = Phaser.Math.Between(0, cam.height); }
        else if (side === 2) { x = Phaser.Math.Between(0, cam.width); y = cam.height + 30; }
        else { x = -30; y = Phaser.Math.Between(0, cam.height); }

        const enemy = new Enemy(scene, x, y, monsterKey, stats);
        scene.enemies.add(enemy);
    }

    onEnemyKilled() {
        if (this.isBossStage) return;
        this.stageKills++;
        this.syncUI();
        this.checkStageCompletion();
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

    onBossKilled() {
        const scene = this.scene;
        this.clearTimers();
        scene.bossBullets.clear(true, true);
        scene.uiManager.showBossHealthBar(false);

        const toast = scene.add.text(scene.cameras.main.width / 2, scene.cameras.main.height / 2 - 40,
            `STAGE ${this.currentStage} CLEAR!`,
            { fontSize: '36px', fill: '#00ff88', fontStyle: 'bold', backgroundColor: '#111111', padding: { x: 16, y: 8 } }
        ).setOrigin(0.5).setDepth(20);

        scene.time.delayedCall(1500, () => {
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

        const bossKey = config.bossKey || 'boss1';
        const baseBoss = bossStats[bossKey] || { name: '보스', frame: 0, hp: 100, score: 1000, moveSpeed: 100 };
        const hpMult = config.hpMultiplier || 1;
        const bossData = { ...baseBoss, hp: Math.ceil(baseBoss.hp * hpMult) };

        const boss = new Boss(scene, scene.cameras.main.width / 2, 100, 'boss_sprites', bossData);
        scene.bossGroup.add(boss);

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
