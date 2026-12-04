import Phaser from 'phaser';

/**
 * 일반 몬스터 클래스 (AI 타입별 이동 및 공격 패턴 지원)
 */
export default class Enemy extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, texture, stats) {
        super(scene, x, y, texture);
        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.scene = scene;
        this.hp = stats.hp;
        this.maxHp = stats.hp;
        this.scoreValue = stats.score;
        this.aiType = stats.aiType || 'chase';
        this.moveSpeed = stats.moveSpeed || 100;
        this.lastAttackTime = 0;

        if (stats.scale) {
            this.setScale(stats.scale);
            this.body.setSize(24, 24);
        } else {
            this.setScale(0.5);
            this.body.setSize(128, 128);
        }

        this.hpBar = scene.add.graphics().setDepth(15).setVisible(false);
        this.once('destroy', () => {
            if (this.hpBar) {
                this.hpBar.destroy();
                this.hpBar = null;
            }
        });
    }

    updateHpBar() {
        if (!this.hpBar || !this.active) return;
        const ratio = Phaser.Math.Clamp(this.hp / this.maxHp, 0, 1);
        if (ratio >= 1 || ratio <= 0) {
            this.hpBar.setVisible(false);
            return;
        }
        const barW = this.isGoldenMimic ? 46 : 34;
        const barH = 5;
        const bx = this.x - barW / 2;
        const by = this.y - (this.displayHeight * 0.5) - 10;

        this.hpBar.setVisible(true);
        this.hpBar.clear();
        this.hpBar.fillStyle(0x000000, 0.75).fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        const fillColor = this.isGoldenMimic ? 0xffd700 : (ratio > 0.4 ? 0x22ee66 : 0xff4444);
        this.hpBar.fillStyle(fillColor, 1).fillRect(bx, by, barW * ratio, barH);
    }

    update(time, delta) {
        if (!this.active || !this.scene.player || this.scene.gameOver) return;

        if (this.hp < this.maxHp) {
            this.updateHpBar();
        }

        const player = this.scene.player;
        const dist = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);

        if (this.aiType === 'ranged') {
            // 일반 몬스터는 투사체를 발사하지 않고, 약간의 각도 편차를 두어 포위 추격
            const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y) + (dist > 140 ? 0.35 : 0);
            this.scene.physics.velocityFromRotation(angle, this.moveSpeed * 1.15, this.body.velocity);
        } else if (this.aiType === 'dash') {
            // 돌진형: 가까워지면(180px 이내) 빠르게 돌진
            const speed = dist < 180 ? this.moveSpeed * 1.8 : this.moveSpeed;
            this.scene.physics.moveToObject(this, player, speed);
        } else {
            // 기본 추적형 ('chase' / 'tank')
            this.scene.physics.moveToObject(this, player, this.moveSpeed);
        }

        // 이동 방향에 따른 좌우 반전
        if (this.body.velocity.x < 0) {
            this.flipX = true;
        } else if (this.body.velocity.x > 0) {
            this.flipX = false;
        }
    }

    fireAtPlayer(player) {
        const bullet = this.scene.bossBullets.get(this.x, this.y);
        if (!bullet) return;

        bullet.setActive(true).setVisible(true);
        bullet.setScale(0.08);
        bullet.body.setSize(12, 12);

        const angle = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
        this.scene.physics.velocityFromRotation(angle, 220, bullet.body.velocity);

        this.scene.time.delayedCall(3000, () => {
            if (bullet.active) bullet.destroy();
        });
    }
}
