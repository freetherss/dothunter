import { itemMap, weaponStats } from '../config/gameConfig.js';

/**
 * 게임 내 HUD(체력 바, 무기 인벤토리/고정 슬롯, 점수, 레벨, 스테이지 정보, 보스 체력 바)를 관리하는 클래스
 */
export default class UIManager {
    constructor(scene) {
        this.scene = scene;
        const width = scene.cameras.main.width;
        const height = scene.cameras.main.height;

        // Player Health Bar
        this.healthBarBg = scene.add.graphics().fillStyle(0x808080, 1).fillRect(10, 10, 200, 20);
        this.healthBar = scene.add.graphics();

        // Score & Level
        this.scoreText = scene.add
            .text(width - 10, 10, `Score: ${scene.score}`, { fontSize: '20px', fill: '#fff' })
            .setOrigin(1, 0);
        this.levelText = scene.add
            .text(width - 10, 35, 'Lv.1 (0/100)', { fontSize: '16px', fill: '#ffd700' })
            .setOrigin(1, 0);

        // Stage UI
        this.stageText = scene.add.text(10, 40, 'Stage: 1', { fontSize: '20px', fill: '#fff' });
        this.killsText = scene.add.text(10, 60, 'Kills: 0/10', { fontSize: '20px', fill: '#fff' });
        this.timerText = scene.add.text(10, 80, 'Time: 00:00', { fontSize: '20px', fill: '#fff' });

        // Boss Health Bar
        const bossHealthBarX = width / 2 - 150;
        this.bossHealthBarBg = scene.add
            .graphics()
            .fillStyle(0x808080, 1)
            .fillRect(bossHealthBarX, 20, 300, 20)
            .setVisible(false);
        this.bossHealthBar = scene.add.graphics().setVisible(false);

        // Weapon Slots Container (Bottom Left)
        this.slotObjects = [];
        this.slotY = height - 40;
        this.fusionHintText = scene.add.text(10, height - 85, '[F] 무기 조합 (2개 이상) | 아이콘 클릭: 버리기', {
            fontSize: '13px',
            fill: '#cccccc'
        });

        this.updateHealthBar(scene.player.health, scene.player.maxHealth);
    }

    updateHealthBar(health, maxHealth) {
        this.healthBar.clear();
        const ratio = Math.max(0, health / maxHealth);
        const color = ratio > 0.3 ? 0x00ff00 : 0xff0000;
        this.healthBar.fillStyle(color, 1).fillRect(10, 10, 200 * ratio, 20);
    }

    updateScore(score) {
        this.scoreText.setText(`Score: ${score}`);
    }

    updateLevel(level, score, nextLevelScore) {
        this.levelText.setText(`Lv.${level} (${score}/${nextLevelScore})`);
    }

    updateWeaponSlots(inventory, maxSlots, fixedWeapon) {
        this.slotObjects.forEach(obj => obj.destroy());
        this.slotObjects = [];

        const slotSize = 44;
        const gap = 8;
        let startX = 32;

        // 일반 무기 슬롯 (2~6칸)
        for (let i = 0; i < maxSlots; i++) {
            const x = startX + i * (slotSize + gap);
            const box = this.scene.add.rectangle(x, this.slotY, slotSize, slotSize, 0x222222, 0.85)
                .setStrokeStyle(2, i === 0 && !fixedWeapon ? 0x00ff88 : 0x888888)
                .setDepth(5);
            this.slotObjects.push(box);

            const weaponKey = inventory[i];
            if (weaponKey && itemMap[weaponKey]) {
                const itemData = itemMap[weaponKey];
                const iconScale = itemData.sheet === 'weapon_sprites' ? 0.11 : 0.065;
                const icon = this.scene.add.sprite(x, this.slotY, itemData.sheet || 'item_sprites', itemData.frame)
                    .setScale(iconScale)
                    .setTint(itemData.tint ?? 0xffffff)
                    .setDepth(6)
                    .setInteractive({ useHandCursor: true });

                icon.on('pointerdown', () => {
                    this.scene.discardWeaponAt(i);
                });
                this.slotObjects.push(icon);
            }
        }

        // 고정 무기 칸 (조합 무기 전용)
        const fixedX = startX + maxSlots * (slotSize + gap) + 20;
        const fixedBox = this.scene.add.rectangle(fixedX, this.slotY, slotSize + 6, slotSize + 6, 0x332200, 0.9)
            .setStrokeStyle(2, fixedWeapon ? 0xffd700 : 0x665500)
            .setDepth(5);
        const fixedLabel = this.scene.add.text(fixedX, this.slotY - 32, 'FIXED', {
            fontSize: '11px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(6);
        this.slotObjects.push(fixedBox, fixedLabel);

        if (fixedWeapon) {
            const isProc = typeof fixedWeapon === 'object' && fixedWeapon.isProcedural;
            const labelText = isProc ? fixedWeapon.label : (weaponStats[fixedWeapon]?.label || fixedWeapon);
            const badgeColor = isProc ? Phaser.Display.Color.IntegerToColor(fixedWeapon.tint).rgba : '#ffd700';
            const badge = this.scene.add.text(fixedX, this.slotY, labelText.slice(0, 6).toUpperCase(), {
                fontSize: '11px',
                fill: badgeColor,
                fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(6);
            this.slotObjects.push(badge);
        }
    }

    updateStageUI({ currentStage, subStage = 1, stageKills, killTarget = 10, stageTimer, isBossStage, themeName = '' }) {
        const themeLabel = themeName ? ` (${themeName})` : '';
        if (isBossStage) {
            this.stageText.setText(`Stage: ${currentStage}-5 BOSS${themeLabel}`);
            this.killsText.setText('Defeat the Boss!');
        } else {
            this.stageText.setText(`Stage: ${currentStage}-${subStage}${themeLabel}`);
            this.killsText.setText(`Kills: ${stageKills}/${killTarget}`);
        }

        const minutes = Math.floor(stageTimer / 60).toString().padStart(2, '0');
        const seconds = (stageTimer % 60).toString().padStart(2, '0');
        this.timerText.setText(`Time: ${minutes}:${seconds}`);
    }

    showBossHealthBar(visible) {
        this.bossHealthBarBg.setVisible(visible);
        this.bossHealthBar.setVisible(visible);
    }

    updateBossHealthBar(boss) {
        if (!boss || !boss.active) {
            this.showBossHealthBar(false);
            return;
        }
        this.showBossHealthBar(true);
        this.bossHealthBar.clear();
        const ratio = Math.max(0, boss.hp / boss.maxHealth);
        const bossHealthBarX = this.scene.cameras.main.width / 2 - 150;
        this.bossHealthBar.fillStyle(0xff0000, 1).fillRect(bossHealthBarX, 20, 300 * ratio, 20);
    }
}
