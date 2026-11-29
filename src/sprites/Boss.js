import Phaser from 'phaser';

export default class Boss extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, texture, bossData) {
        super(scene, x, y, texture, bossData.frame);

        scene.add.existing(this);
        scene.physics.add.existing(this);
        this.body.setImmovable(true); // 물리적 밀려남 방지
        this.body.moves = true; // 이동은 가능

        this.scene = scene;
        this.hp = bossData.hp;
        this.maxHealth = bossData.hp;
        this.moveSpeed = bossData.moveSpeed || 100; // 설정된 속도 사용

        // Removing this as it conflicts with manual bounds checking or causes issues
        // this.setCollideWorldBounds(true);

        // State machine
        this.states = {
            IDLE: 'idle',
            MOVE: 'move',
            ATTACK: 'attack'
        };
        this.currentState = this.states.IDLE;
        this.stateTimer = scene.time.addEvent({
            delay: 2000,
            callback: this.changeState,
            callbackScope: this,
            loop: true
        });

        // Movement
        this.moveSpeed = 100;
        this.setVelocityToRandomDirection();
    }

    setVelocityToRandomDirection() {
        const angle = Phaser.Math.Between(0, 359);
        this.scene.physics.velocityFromAngle(angle, this.moveSpeed, this.body.velocity);
    }

    changeState() {
        // Simple state change logic: alternate between moving and idling
        if (this.currentState === this.states.MOVE) {
            this.currentState = this.states.IDLE;
            this.body.setVelocity(0, 0);
            // Trigger attack when entering IDLE state
            this.attack();
        } else {
            this.currentState = this.states.MOVE;
            this.setVelocityToRandomDirection();
        }
    }

    update(time, delta) {
        if (!this.active) return;
        
        // 보스가 주기적으로 상태를 변경하도록 보장 (stateTimer가 의도치 않게 멈췄을 경우 대비)
        if (!this.stateTimer || this.stateTimer.paused) {
            this.stateTimer = this.scene.time.addEvent({
                delay: 2000,
                callback: this.changeState,
                callbackScope: this,
                loop: true
            });
        }

        // Flip sprite based on horizontal movement
        if (this.body.velocity.x < 0) {
            this.flipX = true;
        } else if (this.body.velocity.x > 0) {
            this.flipX = false;
        }

        // Ensure boss stays within screen bounds
        const worldWidth = this.scene.cameras.main.width;
        const worldHeight = this.scene.cameras.main.height;
        const bodyWidth = this.body.width;
        const bodyHeight = this.body.height;

        // Bounce off horizontal bounds
        if (this.body.x < 0) {
            this.body.x = 0;
            this.body.velocity.x *= -1;
        } else if (this.body.x + bodyWidth > worldWidth) {
            this.body.x = worldWidth - bodyWidth;
            this.body.velocity.x *= -1;
        }

        // Bounce off vertical bounds (full screen height now)
        if (this.body.y < 0) {
            this.body.y = 0;
            this.body.velocity.y *= -1;
        } else if (this.body.y + bodyHeight > worldHeight) {
            this.body.y = worldHeight - bodyHeight;
            this.body.velocity.y *= -1;
        }
    }

    takeDamage(damage) {
        this.hp -= damage;
        if (this.hp <= 0) {
            this.die();
        }
    }

    die() {
        // Handle boss death (e.g., explosion, game clear)
        console.log('Boss defeated!');
        this.stateTimer.destroy();
        this.destroy();
    }

    attack() {
        if (!this.active) return;

        const numBullets = 8;
        const angleStep = 360 / numBullets;
        const speed = 200;

        for (let i = 0; i < numBullets; i++) {
            const angle = Phaser.Math.DegToRad(i * angleStep);
            const velocity = this.scene.physics.velocityFromAngle(i * angleStep, speed);

            const bullet = this.scene.bossBullets.get(this.x, this.y, 'boss_bullet_effect');
            if (bullet) {
                bullet.setActive(true)
                    .setVisible(true)
                    .setScale(0.1)
                    .setTint(0xff8080); // Tint red to distinguish
                
                bullet.body.setSize(bullet.width * bullet.scaleX, bullet.height * bullet.scaleY);
                bullet.body.setVelocity(velocity.x, velocity.y);
            }
        }
    }
}
