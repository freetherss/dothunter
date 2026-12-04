import Phaser from 'phaser';
import { BOSS_MODULES, ALL_BOSS_MODULE_IDS } from '../systems/BossModules.js';

export default class Boss extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, texture, bossData) {
        super(scene, x, y, texture, bossData.frame ?? 0);

        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.setScale(0.72).setDepth(6);
        this.body.setSize(280, 260).setOffset(124, 118);
        this.body.setImmovable(true);
        this.body.moves = true;

        this.scene = scene;
        this.bossName = bossData.name || '보스';
        this.hp = bossData.hp;
        this.maxHealth = bossData.hp;
        this.scoreValue = bossData.score || 1000;
        this.moveSpeed = bossData.moveSpeed || 110;
        this.modules = Array.isArray(bossData.modules) && bossData.modules.length > 0
            ? [...bossData.modules]
            : ['charge_dash', 'ring_burst'];
        this.moduleIndex = 0;
        this.isEnraged = false;
        this.isPhaseTransitioning = false;
        this.isRandomCombo = Boolean(bossData.isRandomCombo);

        // 소프트 DPS 캡 (1초 윈도우당 최대 체력의 10% 초과분 감쇄)
        this.damageWindowStart = scene.time.now;
        this.windowDamage = 0;

        if (bossData.tint) {
            this.customTint = bossData.tint;
            this.setTint(bossData.tint);
        }

        this.activeTelegraphs = [];
        this.activeTimers = [];

        this.states = {
            IDLE: 'idle',
            MOVE: 'move',
            ATTACK: 'attack'
        };
        this.currentState = this.states.MOVE;
        this._startStateLoop(1350);
        this.setVelocityToRandomDirection();

        // 스폰 직후 0.9초 만에 첫 기믹 즉시 개시
        this.registerTimer(scene.time.delayedCall(900, () => {
            if (this.active && !this.scene.gameOver && !this.isPhaseTransitioning) {
                this.attack();
            }
        }));
    }

    _startStateLoop(delayMs) {
        if (this.stateTimer) {
            this.stateTimer.remove(false);
            this.stateTimer = null;
        }
        this.stateTimer = this.scene.time.addEvent({
            delay: delayMs,
            callback: this.changeState,
            callbackScope: this,
            loop: true
        });
    }

    registerTelegraph(obj) {
        this.activeTelegraphs.push(obj);
        return obj;
    }

    registerTimer(evt) {
        this.activeTimers.push(evt);
        return evt;
    }

    cleanupEffects() {
        this.activeTelegraphs.forEach(obj => {
            if (obj && obj.active !== false) obj.destroy();
        });
        this.activeTelegraphs = [];

        this.activeTimers.forEach(evt => {
            if (evt && !evt.hasDispatched) evt.remove(false);
        });
        this.activeTimers = [];
    }

    /**
     * 보스 초당 5.5% 하드 DPS 캡 + 50% 페이즈 게이트를 적용해 실제 피해량을 반환합니다.
     * 어떤 다단히트/초고화력 빌드라도 최소 20~35초의 보스전 및 전 페이즈 기믹 체험을 보장합니다.
     */
    applyBossDamage(rawDamage) {
        if (!this.active || this.isPhaseTransitioning) return 0;

        const now = this.scene.time.now;
        if (now - this.damageWindowStart >= 1000) {
            this.damageWindowStart = now;
            this.windowDamage = 0;
        }

        const hardCap = this.maxHealth * 0.055;
        const remaining = hardCap - this.windowDamage;
        if (remaining <= 0) {
            return 0;
        }

        const effectiveDamage = Math.min(rawDamage, remaining);
        if (effectiveDamage <= 0) return 0;

        const phaseGateHp = this.maxHealth * 0.5;

        // 50% 페이즈 게이트: 1페이즈에서 한 번에 50% 아래로 뚫리는 것을 차단하고 광폭화 연출 발동
        if (!this.isEnraged && this.hp - effectiveDamage <= phaseGateHp) {
            const clamped = Math.max(1, this.hp - phaseGateHp);
            this.hp = phaseGateHp;
            this.windowDamage += clamped;
            this.checkPhaseTransition();
            return clamped;
        }

        this.hp -= effectiveDamage;
        this.windowDamage += effectiveDamage;
        return effectiveDamage;
    }

    checkPhaseTransition() {
        if (this.isEnraged || !this.active) return;
        if (this.hp <= this.maxHealth * 0.5) {
            this.isEnraged = true;
            this.isPhaseTransitioning = true;
            this.body.setVelocity(0, 0);
            this.cleanupEffects();

            this.moveSpeed = Math.round(this.moveSpeed * 1.25);
            this.customTint = 0xff5555;
            this.setTint(0xffffff);

            // 페이즈 2 돌입 시 아직 없는 랜덤 기믹 모듈 1개 추가 해금
            const unused = ALL_BOSS_MODULE_IDS.filter(id => !this.modules.includes(id));
            if (unused.length > 0) {
                this.modules.push(Phaser.Utils.Array.GetRandom(unused));
            }

            this.scene.soundManager?.playJackpot();
            this.scene.cameras.main.shake(260, 0.012);
            this.scene.weaponSystem?.spawnExplosionFx(this.x, this.y, 170, 0xff2266);
            this.scene.showCenterToast?.(`★ ${this.bossName} PHASE 2 광폭화! ★`, '#ff4466');
            this.scene.uiManager?.updateBossHealthBar(this);

            // 1.1초 무적 전환 연출 후 2페이즈 개시
            this.scene.tweens.add({
                targets: this,
                alpha: 0.45,
                duration: 120,
                yoyo: true,
                repeat: 4,
                onComplete: () => {
                    if (!this.active) return;
                    this.setAlpha(1);
                    this.setTint(this.customTint);
                    this.isPhaseTransitioning = false;
                    this._startStateLoop(950);
                    this.setVelocityToRandomDirection();
                }
            });
        }
    }

    setVelocityToRandomDirection() {
        const angle = Phaser.Math.Between(0, 359);
        this.scene.physics.velocityFromAngle(angle, this.moveSpeed, this.body.velocity);
    }

    changeState() {
        if (!this.active || this.scene.gameOver || this.isPhaseTransitioning) return;
        if (this.currentState === this.states.MOVE) {
            this.currentState = this.states.IDLE;
            this.body.setVelocity(0, 0);
            this.attack();
        } else {
            this.currentState = this.states.MOVE;
            this.setVelocityToRandomDirection();
        }
    }

    update(time, delta) {
        if (!this.active) return;

        if (!this.stateTimer || this.stateTimer.paused) {
            this._startStateLoop(this.isEnraged ? 950 : 1350);
        }

        if (this.body.velocity.x < 0) {
            this.flipX = true;
        } else if (this.body.velocity.x > 0) {
            this.flipX = false;
        }

        const worldWidth = this.scene.worldWidth || this.scene.cameras.main.width;
        const worldHeight = this.scene.worldHeight || this.scene.cameras.main.height;
        const bodyWidth = this.body.width;
        const bodyHeight = this.body.height;

        // 넓은 오픈맵에서 보스가 플레이어와 너무 멀어지면(420px+) 플레이어 방향으로 자동 추격
        if (this.scene.player?.active && !this.isPhaseTransitioning && this.currentState === this.states.MOVE) {
            const distToPlayer = Phaser.Math.Distance.Between(this.x, this.y, this.scene.player.x, this.scene.player.y);
            if (distToPlayer > 420) {
                const chaseAngle = Phaser.Math.Angle.Between(this.x, this.y, this.scene.player.x, this.scene.player.y);
                this.scene.physics.velocityFromRotation(chaseAngle, this.moveSpeed * 1.25, this.body.velocity);
            }
        }

        if (this.body.x < 0) {
            this.body.x = 0;
            this.body.velocity.x *= -1;
        } else if (this.body.x + bodyWidth > worldWidth) {
            this.body.x = worldWidth - bodyWidth;
            this.body.velocity.x *= -1;
        }

        if (this.body.y < 0) {
            this.body.y = 0;
            this.body.velocity.y *= -1;
        } else if (this.body.y + bodyHeight > worldHeight) {
            this.body.y = worldHeight - bodyHeight;
            this.body.velocity.y *= -1;
        }
    }

    die() {
        this.cleanupEffects();
        if (this.stateTimer) {
            this.stateTimer.remove(false);
            this.stateTimer = null;
        }
        this.destroy();
    }

    _spawnBullet(angleDeg, speed = 220) {
        const bullet = this.scene.bossBullets.get(this.x, this.y, 'boss_bullet_effect');
        if (!bullet) return;

        bullet.setActive(true)
            .setVisible(true)
            .setScale(0.1)
            .setTint(this.isEnraged ? 0xff4488 : 0xff8080);

        bullet.body.setSize(bullet.width * bullet.scaleX, bullet.height * bullet.scaleY);
        this.scene.physics.velocityFromAngle(angleDeg, speed, bullet.body.velocity);

        this.scene.time.delayedCall(4000, () => {
            if (bullet.active) bullet.destroy();
        });
    }

    attack() {
        if (!this.active || !this.scene.player || this.scene.gameOver) return;

        const moduleId = this.modules[this.moduleIndex % this.modules.length];
        this.moduleIndex++;

        const mod = BOSS_MODULES[moduleId];
        if (mod && typeof mod.execute === 'function') {
            mod.execute(this, this.scene, this.isEnraged);
        }
    }
}
