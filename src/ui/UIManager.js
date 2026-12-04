import { itemMap, weaponStats } from '../config/gameConfig.js';
import { getRarityInfo } from '../config/weaponTraits.js';
import { getModuleLabels } from '../systems/BossModules.js';

/**
 * 게임 내 HUD(체력 바, 무기 인벤토리/고정 슬롯 & 상세 패널, 점수, 레벨, 스테이지 정보, 오토/대시 상태, 보스 체력 바)를 관리하는 클래스
 */
export default class UIManager {
    constructor(scene) {
        this.scene = scene;
        const width = scene.cameras.main.width;
        const height = scene.cameras.main.height;

        // Player Health Bar
        this.healthBarBg = scene.add.graphics().fillStyle(0x808080, 1).fillRect(10, 10, 200, 20).setDepth(5);
        this.healthBar = scene.add.graphics().setDepth(6);

        // Score & Level & Action Status (Top Right)
        this.scoreText = scene.add
            .text(width - 10, 10, `Score: ${scene.score}`, { fontSize: '20px', fill: '#fff' })
            .setOrigin(1, 0)
            .setDepth(6);
        this.levelText = scene.add
            .text(width - 10, 35, 'Lv.1 (0/100)', { fontSize: '16px', fill: '#ffd700' })
            .setOrigin(1, 0)
            .setDepth(6);
        this.actionStatusText = scene.add
            .text(width - 10, 58, '[Space] DASH: READY', {
                fontSize: '13px',
                fill: '#00ff88',
                backgroundColor: '#00000088',
                padding: { x: 6, y: 2 }
            })
            .setOrigin(1, 0)
            .setDepth(6);
        this.statsSummaryText = scene.add
            .text(width - 10, 82, 'ATK x1.0 | CRIT 12% | SPD 200', {
                fontSize: '12px',
                fill: '#fde047',
                backgroundColor: '#00000088',
                padding: { x: 6, y: 2 }
            })
            .setOrigin(1, 0)
            .setDepth(6);

        // Stage UI (Top Left)
        this.stageText = scene.add.text(10, 40, 'Stage: 1', { fontSize: '20px', fill: '#fff' }).setDepth(6);
        this.killsText = scene.add.text(10, 62, 'Kills: 0/10', { fontSize: '18px', fill: '#fff' }).setDepth(6);
        this.timerText = scene.add.text(10, 84, 'Time: 00:00', { fontSize: '18px', fill: '#fff' }).setDepth(6);

        // Boss Health Bar & Name/Modules Tag
        const bossHealthBarX = width / 2 - 150;
        this.bossNameText = scene.add
            .text(width / 2, 12, '', {
                fontSize: '13px',
                fill: '#ffdd66',
                fontStyle: 'bold',
                backgroundColor: '#110011bb',
                padding: { x: 8, y: 2 }
            })
            .setOrigin(0.5, 0)
            .setDepth(7)
            .setVisible(false);
        this.bossHealthBarBg = scene.add
            .graphics()
            .fillStyle(0x441111, 1)
            .fillRect(bossHealthBarX, 34, 300, 18)
            .setDepth(5)
            .setVisible(false);
        this.bossHealthBar = scene.add.graphics().setDepth(6).setVisible(false);

        // Weapon Slots Container (Bottom Left)
        this.slotObjects = [];
        this.slotY = height - 38;
        this.fusionHintText = scene.add.text(
            10,
            height - 84,
            '[WASD] 이동 | [Space] 대시 | [F] 무기 합체 가챠 | 아이콘 클릭: 버리기',
            {
                fontSize: '12px',
                fill: '#dddddd',
                backgroundColor: '#00000077',
                padding: { x: 4, y: 2 }
            }
        ).setDepth(6);

        // Fixed Weapon Info Panel (Bottom Right / Center-Right)
        this.fixedInfoText = scene.add.text(width - 12, height - 16, '', {
            fontSize: '12px',
            fill: '#ffd700',
            backgroundColor: '#111122cc',
            padding: { x: 8, y: 5 },
            align: 'right',
            lineSpacing: 3
        }).setOrigin(1, 1).setDepth(6).setVisible(false);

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

    updateActionStatus(dashRemainMs = 0) {
        const dashLabel = dashRemainMs > 0 ? `${(dashRemainMs / 1000).toFixed(1)}s` : 'READY';
        this.actionStatusText.setText(`[Space] DASH: ${dashLabel}`);
        this.actionStatusText.setColor(dashRemainMs > 0 ? '#93c5fd' : '#00ff88');
    }

    updateStats(damageMultiplier = 1, critChance = 0.12, playerSpeed = 200) {
        const atk = damageMultiplier.toFixed(2);
        const crit = Math.round(critChance * 100);
        const spd = Math.round(playerSpeed);
        this.statsSummaryText.setText(`ATK x${atk} | CRIT ${crit}% | SPD ${spd}`);
    }

    updateWeaponSlots(inventory, maxSlots, fixedWeapon) {
        this.slotObjects.forEach(obj => {
            if (obj && obj.active !== false) obj.destroy();
        });
        this.slotObjects = [];

        const slotSize = 42;
        const gap = 7;
        const startX = 30;

        // 일반 무기 슬롯 (2~6칸) - 드랍 등급별 테두리 색상 표시
        for (let i = 0; i < maxSlots; i++) {
            const x = startX + i * (slotSize + gap);
            const rawItem = inventory[i];
            const weaponKey = typeof rawItem === 'object' && rawItem ? rawItem.key : rawItem;
            const itemRarity = typeof rawItem === 'object' && rawItem?.rarity ? rawItem.rarity : 'common';
            const rarityInfo = getRarityInfo(itemRarity);
            const borderHex = weaponKey
                ? (itemRarity !== 'common' ? rarityInfo.hex : (i === 0 && !fixedWeapon ? 0x00ff88 : 0x888888))
                : 0x555555;

            const box = this.scene.add.rectangle(x, this.slotY, slotSize, slotSize, 0x222222, 0.85)
                .setStrokeStyle(itemRarity === 'legendary' ? 3 : 2, borderHex)
                .setDepth(5);
            this.slotObjects.push(box);

            if (weaponKey && itemMap[weaponKey]) {
                const itemData = itemMap[weaponKey];
                const iconScale = itemData.sheet === 'weapon_sprites' ? 1.0 : 0.062;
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

        // 고정 무기 칸 (조합 무기 전용 - 4등급 색상 & 슬롯 현황 표시)
        const fixedX = startX + maxSlots * (slotSize + gap) + 18;
        const fixedRarityInfo = fixedWeapon ? getRarityInfo(fixedWeapon.rarity || 'common') : null;
        const tierHex = fixedRarityInfo ? fixedRarityInfo.hex : 0x665500;
        const fixedBox = this.scene.add.rectangle(fixedX, this.slotY, slotSize + 6, slotSize + 6, 0x221a33, 0.92)
            .setStrokeStyle(fixedWeapon?.rarity === 'legendary' ? 3 : 2, tierHex)
            .setDepth(5);
        const fixedLabelText = fixedWeapon ? `[${fixedWeapon.rarityLabel || fixedWeapon.tier || '보통'}]` : 'FIXED';
        const fixedLabel = this.scene.add.text(fixedX, this.slotY - 30, fixedLabelText, {
            fontSize: '11px',
            fill: fixedWeapon?.rarityColor || fixedWeapon?.tierColor || '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(6);
        this.slotObjects.push(fixedBox, fixedLabel);

        if (fixedWeapon) {
            const isProc = typeof fixedWeapon === 'object' && fixedWeapon.isProcedural;
            const fixedIcon = this.scene.add.sprite(fixedX, this.slotY, 'weapon_sprites', fixedWeapon.frame ?? 0)
                .setScale(1.1)
                .setTint(fixedWeapon.tint ?? 0xffffff)
                .setDepth(6);
            this.slotObjects.push(fixedIcon);

            // 우하단 고정 무기 상세 정보 패널 갱신
            const labelText = isProc ? fixedWeapon.label : (weaponStats[fixedWeapon]?.label || fixedWeapon);
            const rBadge = `[${fixedWeapon.rarityLabel || fixedWeapon.tier || '보통'}] `;
            const slotStr = isProc ? `슬롯 ${(fixedWeapon.traits || []).length}/${fixedWeapon.maxTraitSlots || 4}` : '';
            const statsLine = isProc
                ? `DMG ${fixedWeapon.damage} | ${fixedWeapon.cooldown}ms | ${slotStr} | ${(fixedWeapon.traitLabels || []).join('·')}`
                : '';
            this.fixedInfoText
                .setText(`${rBadge}${labelText}\n${statsLine}`)
                .setColor(fixedWeapon.rarityColor || fixedWeapon.tierColor || '#ffd700')
                .setVisible(true);
        } else {
            this.fixedInfoText.setVisible(false);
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
        this.bossNameText.setVisible(visible);
        this.bossHealthBarBg.setVisible(visible);
        this.bossHealthBar.setVisible(visible);
    }

    updateBossHealthBar(boss) {
        if (!boss || !boss.active) {
            this.showBossHealthBar(false);
            return;
        }
        this.showBossHealthBar(true);
        const modLabels = getModuleLabels(boss.modules || []).join(' · ');
        const rageTag = boss.isEnraged ? ' [ENRAGED]' : '';
        this.bossNameText.setText(`${boss.bossName || 'BOSS'}${rageTag} [${modLabels}]`);
        this.bossNameText.setColor(boss.isEnraged ? '#ff5577' : '#ffdd66');

        this.bossHealthBar.clear();
        const ratio = Math.max(0, boss.hp / boss.maxHealth);
        const bossHealthBarX = this.scene.cameras.main.width / 2 - 150;
        const barColor = boss.isEnraged ? 0xff2266 : 0xff3333;
        this.bossHealthBar.fillStyle(barColor, 1).fillRect(bossHealthBarX, 34, 300 * ratio, 18);
    }
}
