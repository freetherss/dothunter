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

        this.setScale(0.5);
        this.body.setSize(128, 128);
    }

    update(time, delta) {
        if (!this.active || !this.scene.player || this.scene.gameOver) return;

        const player = this.scene.player;
        const dist = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);

        if (this.aiType === 'ranged') {
            // 원거리형: 일정 거리(220px) 밖이면 접근, 안이면 멈추고 탄환 발사
            if (dist > 220) {
                this.scene.physics.moveToObject(this, player, this.moveSpeed);
            } else {
                this.body.setVelocity(0, 0);
                if (time - this.lastAttackTime > 2000) {
                    this.lastAttackTime = time;
                    this.fireAtPlayer(player);
                }
            }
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
