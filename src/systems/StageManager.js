import Phaser from 'phaser';
import { stageConfig, monsterStats, bossStats, weaponStats } from '../config/gameConfig.js';
import { generateRandomBoss, getModuleLabels } from './BossModules.js';
import Enemy from '../sprites/Enemy.js';
import Boss from '../sprites/Boss.js';

/**
 * 뱀파이어 서바이버형 시간 생존(90초 3웨이브) + 뷰포트 외곽 무한 젠 + 보스 출현 시 잡몹 전멸 집중 매니저
 */
export default class StageManager {
    constructor(scene) {
        this.scene = scene;
        this.currentStage = 1;
        this.waveNumber = 1;
        this.survivalDuration = 90;
        this.stageKills = 0;
        this.totalKills = 0;
        this.stageTimer = this.survivalDuration;
        this.isBossStage = false;
        this.stageTimerEvent = null;
        this.monsterSpawnTimerEvent = null;
        this.relocateTimerEvent = null;
    }

    getStageConfig(stageNumber) {
        if (stageConfig[stageNumber]) {
            return stageConfig[stageNumber];
        }
        const bgKeys = ['bg_grass', 'bg_beach', 'bg_lava', 'game_bg', 'bg_diamond'];
        const allMonsters = Object.keys(monsterStats).filter(k => monsterStats[k].scale);
        const allBosses = Object.keys(bossStats);
        const hpScale = 1 + (stageNumber - 5) * 0.25;

        return {
            themeName: `무한 심연 ${stageNumber}`,
            bgKey: Phaser.Utils.Array.GetRandom(bgKeys),
            killTarget: 0,
            timeLimit: this.survivalDuration,
            monsterSpawnRate: Math.max(320, 480 - (stageNumber - 5) * 25),
            spawnBatch: Math.min(12, 7 + (stageNumber - 5)),
            monsterTypes: Phaser.Utils.Array.Shuffle([...allMonsters]).slice(0, Phaser.Math.Between(4, 6)),
            bossKey: Phaser.Utils.Array.GetRandom(allBosses),
            hpMultiplier: hpScale
        };
    }

    startStage(stageNumber) {
        const scene = this.scene;
        this.currentStage = stageNumber;
        this.waveNumber = 1;
        this.stageKills = 0;
        this.isBossStage = false;

        this.activeConfig = this.getStageConfig(stageNumber);
        if (scene.bgImage && this.activeConfig.bgKey) {
            scene.bgImage.setTexture(this.activeConfig.bgKey);
        }

        this.stageTimer = this.survivalDuration;
        this.clearTimers();

        // 챕터별 필드 도파민 오브젝트(슬롯머신/피의 제단/자석 오브) 배치
        scene.fieldObjectManager?.spawnChapterObjects();

        scene.showCenterToast?.(
            `CHAPTER ${stageNumber}: ${this.activeConfig.themeName} — 90초 생존 시작!`,
            '#38bdf8'
        );

        // 1초 생존 카운트다운 + 30초마다 Wave 1 -> 2 -> 3 가속 -> 0초 도달 시 보스전
        this.stageTimerEvent = scene.time.addEvent({
            delay: 1000,
            callback: () => {
                if (scene.gameOver || this.isBossStage) return;
                this.stageTimer--;

                if (this.stageTimer === 60 && this.waveNumber < 2) {
                    this.waveNumber = 2;
                    this._applyWaveSpawnTimer();
                    scene.showCenterToast?.('⚠ WAVE 2/3 — 몬스터 무리 가속!', '#fbbf24');
                } else if (this.stageTimer === 30 && this.waveNumber < 3) {
                    this.waveNumber = 3;
                    this._applyWaveSpawnTimer();
                    scene.showCenterToast?.('🔥 WAVE 3/3 — 최종 맹공! 곧 보스 출현!', '#f97316');
                }

                this.syncUI();
                if (this.stageTimer <= 0) {
                    this.startBossStage();
                }
            },
            loop: true
        });

        this._applyWaveSpawnTimer();

        // 넓은 맵에서 플레이어와 멀어진 일반 몬스터를 뷰포트 외곽으로 재배치
        this.relocateTimerEvent = scene.time.addEvent({
            delay: 1500,
            callback: () => this.relocateFarEnemies(),
            loop: true
        });

        this.syncUI();
    }

    _applyWaveSpawnTimer() {
        const scene = this.scene;
        if (this.monsterSpawnTimerEvent) {
            this.monsterSpawnTimerEvent.remove(false);
            this.monsterSpawnTimerEvent = null;
        }
        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        const waveRateMult = this.waveNumber === 3 ? 0.65 : (this.waveNumber === 2 ? 0.8 : 1.0);
        const spawnRate = Math.max(280, Math.round((config.monsterSpawnRate || 750) * waveRateMult));

        this.monsterSpawnTimerEvent = scene.time.addEvent({
            delay: spawnRate,
            callback: () => this.spawnEnemy(),
            loop: true
        });
    }

    /**
     * 카메라 뷰포트(worldView) 바로 바깥 링에서 월드 경계 내 유효 스폰 좌표 반환
     */
    _getOuterRingSpawnPos() {
        const scene = this.scene;
        const view = scene.cameras.main.worldView;
        const maxW = scene.worldWidth || scene.cameras.main.width;
        const maxH = scene.worldHeight || scene.cameras.main.height;
        const pad = Phaser.Math.Between(45, 100);
        const side = Phaser.Math.Between(0, 3);

        let x, y;
        if (side === 0) {
            x = Phaser.Math.Between(view.left - pad, view.right + pad);
            y = view.top - pad;
        } else if (side === 1) {
            x = view.right + pad;
            y = Phaser.Math.Between(view.top - pad, view.bottom + pad);
        } else if (side === 2) {
            x = Phaser.Math.Between(view.left - pad, view.right + pad);
            y = view.bottom + pad;
        } else {
            x = view.left - pad;
            y = Phaser.Math.Between(view.top - pad, view.bottom + pad);
        }

        // 월드 벽면에 겹치면 플레이어 반대편으로 보정
        x = Phaser.Math.Clamp(x, 36, maxW - 36);
        y = Phaser.Math.Clamp(y, 36, maxH - 36);
        return { x, y };
    }

    relocateFarEnemies() {
        const scene = this.scene;
        if (scene.gameOver || this.isBossStage || !scene.player?.active) return;

        scene.enemies.children.each(enemy => {
            if (!enemy.active) return;
            const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, scene.player.x, scene.player.y);
            if (dist > 760) {
                const pos = this._getOuterRingSpawnPos();
                enemy.setPosition(pos.x, pos.y);
            }
        });
    }

    spawnEnemy() {
        const scene = this.scene;
        if (scene.gameOver || this.isBossStage) return;

        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        if (!config) return;

        const waveBatchBonus = (this.waveNumber - 1) * 2;
        const batchCount = (config.spawnBatch || 3) + waveBatchBonus;
        const waveHpMult = 1 + (this.waveNumber - 1) * 0.25;
        const hpMult = (config.hpMultiplier || 1) * waveHpMult;

        for (let i = 0; i < batchCount; i++) {
            if (scene.enemies.getLength() >= scene.enemies.maxSize) break;

            const monsterKey = Phaser.Utils.Array.GetRandom(config.monsterTypes);
            const baseStats = monsterStats[monsterKey] || { hp: 16, score: 10, moveSpeed: 100, aiType: 'chase', scale: 1.35 };
            const stats = { ...baseStats, hp: Math.ceil(baseStats.hp * hpMult) };
            const { x, y } = this._getOuterRingSpawnPos();

            const enemy = new Enemy(scene, x, y, monsterKey, stats);
            scene.enemies.add(enemy);
        }
    }

    onEnemyKilled() {
        if (this.isBossStage) return;
        this.stageKills++;
        this.totalKills++;
        if (this.stageKills > 0 && this.stageKills % 45 === 0) {
            this.spawnGoldenMimic();
        }
        this.syncUI();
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

        const config = this.activeConfig || this.getStageConfig(this.currentStage);
        const hpMult = config?.hpMultiplier || 1;
        const stats = {
            hp: Math.ceil(130 * hpMult),
            score: 250,
            moveSpeed: 125,
            aiType: 'chase',
            scale: 1.65
        };

        const { x, y } = this._getOuterRingSpawnPos();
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
        scene.showCenterToast?.('★ 황금 미믹 출현! 처치 시 희귀+ 무기 3개 잭팟! ★', '#ffd700');
    }

    onBossKilled(bossX = null, bossY = null) {
        const scene = this.scene;
        this.clearTimers();
        scene.bossBullets.clear(true, true);
        scene.enemies.clear(true, true);
        scene.uiManager.showBossHealthBar(false);

        const stageNum = typeof this.currentStage === 'number' ? this.currentStage : 1;
        const bossGold = Math.round((150 + stageNum * 35) * (scene.goldMult || 1));
        scene.addGold?.(bossGold);
        scene.soundManager?.playJackpot();
        scene.cameras.main.shake(220, 0.012);

        const dropX = bossX ?? scene.player?.x ?? (scene.worldWidth || 800) / 2;
        const dropY = bossY ?? scene.player?.y ?? (scene.worldHeight || 600) / 2;
        scene.weaponSystem?.spawnExplosionFx(dropX, dropY, 140, 0xfbbf24);
        scene.showCenterToast?.(`👑 보스 격파! (+${bossGold}G) 보스 전리품 상자 개봉!`, '#fbbf24');

        scene.time.delayedCall(1000, () => {
            if (scene.gameOver) return;
            scene.showBossRewardModal?.(stageNum, () => {
                if (scene.gameOver) return;
                if (stageNum === 5 && !scene.isEndlessMode) {
                    scene.showVictoryChoiceModal?.();
                } else {
                    this.startStage(stageNum + 1);
                }
            });
        });
    }

    startBossStage() {
        const scene = this.scene;
        this.isBossStage = true;
        this.clearTimers();

        // 보스 출현 시 화면/필드의 일반 몬스터를 모두 정리하고 보스전에 집중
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

        // 플레이어 바로 위쪽(화면 안)에 보스 등장
        const maxW = scene.worldWidth || scene.cameras.main.width;
        const maxH = scene.worldHeight || scene.cameras.main.height;
        const px = scene.player?.x ?? maxW / 2;
        const py = scene.player?.y ?? maxH / 2;
        const bossX = Phaser.Math.Clamp(px, 140, maxW - 140);
        const bossY = py > 300 ? py - 220 : Math.min(maxH - 140, py + 220);

        const boss = new Boss(scene, bossX, bossY, 'boss_sprites', bossData);
        scene.bossGroup.add(boss);

        const modText = getModuleLabels(boss.modules).join(' · ');
        scene.cameras.main.shake(200, 0.01);
        scene.showCenterToast?.(
            `★ BOSS 출현! 잡몹 정리 완료 — ${boss.bossName} [${modText}] ★`,
            boss.isRandomCombo ? '#ff66ff' : '#ff5555'
        );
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
        if (this.relocateTimerEvent) {
            this.relocateTimerEvent.remove(false);
            this.relocateTimerEvent = null;
        }
    }

    syncUI() {
        this.scene.uiManager.updateStageUI({
            currentStage: this.currentStage,
            waveNumber: this.waveNumber,
            stageKills: this.stageKills,
            totalKills: this.totalKills,
            stageTimer: this.stageTimer,
            isBossStage: this.isBossStage,
            themeName: this.activeConfig?.themeName || ''
        });
    }
}
