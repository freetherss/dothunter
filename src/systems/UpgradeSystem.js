import Phaser from 'phaser';

/**
 * Score 기반 레벨업 및 3종 강화 카드 선택 UI를 관리하는 시스템
 */
export default class UpgradeSystem {
    constructor(scene) {
        this.scene = scene;
        this.level = 1;
        this.nextLevelScore = 100;
        this.scoreStep = 150;
        this.damageMultiplier = 1;
        this.cooldownMultiplier = 1;
        this.isChoosing = false;
        this.overlayObjects = [];
    }

    checkLevelUp(currentScore) {
        if (this.isChoosing || this.scene.gameOver) return;
        if (currentScore >= this.nextLevelScore) {
            this.level++;
            this.nextLevelScore += this.scoreStep;
            this.scoreStep += 50;
            this.scene.expandWeaponSlot();
            this.showUpgradeCards();
        }
    }

    showUpgradeCards() {
        const scene = this.scene;
        this.isChoosing = true;
        this.canSelect = false;
        scene.physics.pause();
        scene.soundManager?.playLevelUp();

        setTimeout(() => {
            this.canSelect = true;
        }, 600);

        const cam = scene.cameras.main;
        const bg = scene.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.7).setDepth(20);
        const title = scene.add.text(cam.width / 2, 110, `LEVEL UP! (Lv.${this.level})`, {
            fontSize: '36px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(21);
        const sub = scene.add.text(cam.width / 2, 155, '강화 카드를 1개 선택하세요 (무기 슬롯 +1)', {
            fontSize: '18px',
            fill: '#ffffff'
        }).setOrigin(0.5).setDepth(21);

        this.overlayObjects.push(bg, title, sub);

        const pool = [
            {
                title: '공격력 강화',
                desc: '모든 무기 데미지 +25%',
                color: 0xcc3333,
                apply: () => { this.damageMultiplier += 0.25; }
            },
            {
                title: '공격 속도 강화',
                desc: '공격 쿨타임 -15%',
                color: 0x3388cc,
                apply: () => { this.cooldownMultiplier = Math.max(0.4, this.cooldownMultiplier * 0.85); }
            },
            {
                title: '이동 속도 강화',
                desc: '이동 속도 +25',
                color: 0x33aa55,
                apply: () => { scene.playerSpeed += 25; }
            },
            {
                title: '생존력 강화',
                desc: '최대 HP +20 & 체력 30 회복',
                color: 0xaa55cc,
                apply: () => {
                    scene.player.maxHealth += 20;
                    scene.player.health = Math.min(scene.player.maxHealth, scene.player.health + 30);
                    scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                }
            }
        ];

        const choices = Phaser.Utils.Array.Shuffle(pool).slice(0, 3);
        const cardWidth = 200;
        const gap = 25;
        const startX = cam.width / 2 - (cardWidth + gap);

        choices.forEach((choice, idx) => {
            const x = startX + idx * (cardWidth + gap);
            const y = cam.height / 2 + 20;

            const card = scene.add.rectangle(x, y, cardWidth, 220, choice.color, 0.9)
                .setStrokeStyle(3, 0xffffff)
                .setDepth(21)
                .setInteractive({ useHandCursor: true });

            const cTitle = scene.add.text(x, y - 50, choice.title, {
                fontSize: '20px',
                fill: '#fff',
                fontStyle: 'bold',
                align: 'center'
            }).setOrigin(0.5).setDepth(22);

            const cDesc = scene.add.text(x, y + 20, choice.desc, {
                fontSize: '15px',
                fill: '#eee',
                align: 'center',
                wordWrap: { width: cardWidth - 20 }
            }).setOrigin(0.5).setDepth(22);

            card.on('pointerover', () => card.setScale(1.05));
            card.on('pointerout', () => card.setScale(1));
            card.on('pointerdown', () => {
                if (!this.canSelect) return;
                choice.apply();
                this.closeUpgradeCards();
            });

            this.overlayObjects.push(card, cTitle, cDesc);
        });
    }

    closeUpgradeCards() {
        this.overlayObjects.forEach(obj => obj.destroy());
        this.overlayObjects = [];
        this.isChoosing = false;
        this.scene.uiManager.updateLevel(this.level, this.scene.score, this.nextLevelScore);
        this.scene.physics.resume();
    }
}
