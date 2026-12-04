import Phaser from 'phaser';
import ProceduralWeaponGenerator from './ProceduralWeaponGenerator.js';
import { itemMap } from '../config/gameConfig.js';

const RARITY_CONFIG = {
    COMMON: { label: '일반', weight: 45, bg: 0x3b4252, border: 0xcbd5e1, text: '#e2e8f0' },
    RARE: { label: '희귀', weight: 25, bg: 0x1e3a8a, border: 0x60a5fa, text: '#93c5fd' },
    EPIC: { label: '영웅', weight: 15, bg: 0x581c87, border: 0xc084fc, text: '#e9d5ff' },
    LEGENDARY: { label: '전설', weight: 7, bg: 0x78350f, border: 0xffd700, text: '#fde047' },
    GAMBLE: { label: '도박', weight: 8, bg: 0x7f1d1d, border: 0xff3366, text: '#fda4af' }
};

/**
 * Score 기반 레벨업 + 5단계 등급제/도박 카드 + 리롤([R]) UI를 관리하는 시스템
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
        this.canSelect = false;
        this.freeRerollLeft = 1;
        this.overlayObjects = [];
        this.rerollKeyHandler = null;
    }

    checkLevelUp(currentScore) {
        if (this.isChoosing || this.scene.gameOver || this.scene.isFusing) return;
        if (currentScore >= this.nextLevelScore) {
            this.level++;
            this.nextLevelScore += this.scoreStep;
            this.scoreStep += 50;
            this.wasMaxSlotsOnLevelUp = (this.scene.maxWeaponSlots || 2) >= 6;
            if (!this.wasMaxSlotsOnLevelUp) {
                this.scene.expandWeaponSlot();
            } else {
                this.scene.critChance = Math.min(0.95, (this.scene.critChance || 0.12) + 0.02);
            }
            this.freeRerollLeft = 1;
            this.showUpgradeCards();
        }
    }

    _pickRarity() {
        const entries = Object.entries(RARITY_CONFIG);
        const totalWeight = entries.reduce((sum, [, cfg]) => sum + cfg.weight, 0);
        let roll = Math.random() * totalWeight;
        for (const [key, cfg] of entries) {
            roll -= cfg.weight;
            if (roll <= 0) return key;
        }
        return 'COMMON';
    }

    _getPoolByRarity(rarity) {
        const scene = this.scene;
        const weaponKeys = Object.keys(itemMap).filter(k => itemMap[k].type === 'weapon');

        const pools = {
            COMMON: [
                {
                    id: 'c_dmg',
                    title: '공격력 강화',
                    desc: '모든 무기 데미지 +20%',
                    apply: () => { this.damageMultiplier += 0.2; }
                },
                {
                    id: 'c_spd',
                    title: '공격 속도 강화',
                    desc: '공격 쿨타임 -12%',
                    apply: () => { this.cooldownMultiplier = Math.max(0.35, this.cooldownMultiplier * 0.88); }
                },
                {
                    id: 'c_move',
                    title: '기동력 강화',
                    desc: '이동 속도 +25',
                    apply: () => { scene.playerSpeed += 25; }
                },
                {
                    id: 'c_hp',
                    title: '생존력 강화',
                    desc: '최대 HP +20 & 체력 30 회복',
                    apply: () => {
                        scene.player.maxHealth += 20;
                        scene.player.health = Math.min(scene.player.maxHealth, scene.player.health + 30);
                        scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                    }
                }
            ],
            RARE: [
                {
                    id: 'r_crit_rate',
                    title: '급소 포착',
                    desc: '치명타 확률 +10%',
                    apply: () => { scene.critChance = Math.min(0.85, (scene.critChance || 0.12) + 0.1); }
                },
                {
                    id: 'r_crit_dmg',
                    title: '치명적 일격',
                    desc: '치명타 피해량 +40%',
                    apply: () => { scene.critMultiplier = (scene.critMultiplier || 2.0) + 0.4; }
                },
                {
                    id: 'r_drop',
                    title: '보물 사냥꾼',
                    desc: '무기 드랍률 +6%',
                    apply: () => { scene.dropRateBonus = (scene.dropRateBonus || 0) + 6; }
                },
                {
                    id: 'r_dash',
                    title: '신속 회피',
                    desc: '대시 쿨타임 -25% & 이속 +15',
                    apply: () => {
                        scene.dashCooldown = Math.max(600, Math.round((scene.dashCooldown || 1800) * 0.75));
                        scene.playerSpeed += 15;
                    }
                }
            ],
            EPIC: [
                {
                    id: 'e_dmg',
                    title: '파괴의 본능',
                    desc: '모든 무기 데미지 +45%',
                    apply: () => { this.damageMultiplier += 0.45; }
                },
                (scene.maxWeaponSlots || 2) < 6
                    ? {
                        id: 'e_armory',
                        title: '무기고 확장',
                        desc: '무기 슬롯 +1 & 랜덤 무기 2개 즉시 드랍',
                        apply: () => {
                            scene.expandWeaponSlot();
                            for (let i = 0; i < 2; i++) {
                                const key = Phaser.Utils.Array.GetRandom(weaponKeys);
                                scene.dropItem(
                                    scene.player.x + Phaser.Math.Between(-50, 50),
                                    scene.player.y + Phaser.Math.Between(-50, 50),
                                    key
                                );
                            }
                        }
                    }
                    : {
                        id: 'e_armory_overload',
                        title: '무기고 오버로드',
                        desc: '최대 슬롯 보너스!\n랜덤 무기 3개 드랍 & 공격력 +30%',
                        apply: () => {
                            this.damageMultiplier += 0.3;
                            for (let i = 0; i < 3; i++) {
                                const key = Phaser.Utils.Array.GetRandom(weaponKeys);
                                scene.dropItem(
                                    scene.player.x + Phaser.Math.Between(-55, 55),
                                    scene.player.y + Phaser.Math.Between(-55, 55),
                                    key
                                );
                            }
                            scene.showCenterToast?.('★ 무기고 오버로드! 공격력 +30% ★', '#c084fc');
                        }
                    },
                {
                    id: 'e_vital',
                    title: '불굴의 심장',
                    desc: '최대 HP +40 & 체력 50% 회복',
                    apply: () => {
                        scene.player.maxHealth += 40;
                        scene.player.health = Math.min(scene.player.maxHealth, scene.player.health + Math.round(scene.player.maxHealth * 0.5));
                        scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                    }
                }
            ],
            LEGENDARY: [
                {
                    id: 'l_god',
                    title: '★ 초월 각성 ★',
                    desc: '공격력 +80% & 공속 +25% & 치명타 +15%',
                    apply: () => {
                        this.damageMultiplier += 0.8;
                        this.cooldownMultiplier = Math.max(0.3, this.cooldownMultiplier * 0.75);
                        scene.critChance = Math.min(0.95, (scene.critChance || 0.12) + 0.15);
                        scene.soundManager?.playJackpot();
                        scene.showCenterToast?.('★ 전설 각성 발동! ★', '#ffd700');
                    }
                },
                {
                    id: 'l_jackpot',
                    title: '★ 전설의 무기 상자 ★',
                    desc: '랜덤 무기 3개 즉시 드랍 & 체력 전체 회복',
                    apply: () => {
                        scene.player.health = scene.player.maxHealth;
                        scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                        for (let i = 0; i < 3; i++) {
                            const angle = (Math.PI * 2 / 3) * i;
                            const key = Phaser.Utils.Array.GetRandom(weaponKeys);
                            scene.dropItem(
                                scene.player.x + Math.cos(angle) * 55,
                                scene.player.y + Math.sin(angle) * 55,
                                key
                            );
                        }
                        scene.soundManager?.playJackpot();
                        scene.showCenterToast?.('★ 전설 무기 상자 잭팟! ★', '#ffd700');
                    }
                }
            ],
            GAMBLE: [
                {
                    id: 'g_dice',
                    title: '🎲 올인 주사위',
                    desc: '60% 확률: 공격력 +100%\n40% 확률: 현재 체력 -35% (최소 1 유지)',
                    apply: () => {
                        if (Math.random() < 0.6) {
                            this.damageMultiplier += 1.0;
                            scene.soundManager?.playJackpot();
                            scene.showCenterToast?.('🎲 대박! 공격력 +100%!', '#00ff88');
                        } else {
                            scene.player.health = Math.max(1, Math.round(scene.player.health * 0.65));
                            scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                            scene.soundManager?.playFail();
                            scene.showCenterToast?.('💀 꽝! 체력 -35%...', '#ff4466');
                        }
                    }
                },
                {
                    id: 'g_berserk',
                    title: '🩸 광전사의 계약',
                    desc: '최대 HP -20% (최소 40)\n대신 공속 +30% & 치명타 +20%',
                    apply: () => {
                        scene.player.maxHealth = Math.max(40, Math.round(scene.player.maxHealth * 0.8));
                        scene.player.health = Math.max(1, Math.min(scene.player.health, scene.player.maxHealth));
                        scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                        this.cooldownMultiplier = Math.max(0.3, this.cooldownMultiplier * 0.7);
                        scene.critChance = Math.min(0.95, (scene.critChance || 0.12) + 0.2);
                        scene.soundManager?.playJackpot();
                        scene.showCenterToast?.('🩸 광전사 계약 체결!', '#ff5588');
                    }
                },
                {
                    id: 'g_alchemy',
                    title: '⚗️ 연금술사의 도박',
                    desc: '55% 확률: 고정 무기 즉시 오버클럭(+특성)\n45% 확률: HP -20 & 랜덤 무기 1개',
                    apply: () => {
                        if (Math.random() < 0.55) {
                            if (scene.fixedWeapon) {
                                scene.fixedWeapon = ProceduralWeaponGenerator.overclockWeapon(scene.fixedWeapon);
                            } else {
                                const mats = scene.weaponInventory.length >= 2
                                    ? [...scene.weaponInventory]
                                    : [Phaser.Utils.Array.GetRandom(weaponKeys), Phaser.Utils.Array.GetRandom(weaponKeys)];
                                scene.fixedWeapon = ProceduralWeaponGenerator.overclockWeapon(
                                    ProceduralWeaponGenerator.generate(mats)
                                );
                            }
                            scene.uiManager.updateWeaponSlots(scene.weaponInventory, scene.maxWeaponSlots, scene.fixedWeapon);
                            scene.soundManager?.playJackpot();
                            scene.showCenterToast?.('⚗️ 대성공! 무기 즉시 오버클럭!', '#ffd700');
                        } else {
                            scene.player.health = Math.max(1, scene.player.health - 20);
                            scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
                            const key = Phaser.Utils.Array.GetRandom(weaponKeys);
                            scene.dropItem(scene.player.x + 35, scene.player.y, key);
                            scene.soundManager?.playFail();
                            scene.showCenterToast?.('⚗️ 실험 실패! HP -20 (위로 무기 드랍)', '#ff6666');
                        }
                    }
                }
            ]
        };
        return pools[rarity] || pools.COMMON;
    }

    _rollChoices() {
        const picked = [];
        const usedIds = new Set();
        let guard = 0;

        while (picked.length < 3 && guard < 40) {
            guard++;
            const rarity = this._pickRarity();
            const candidates = this._getPoolByRarity(rarity).filter(c => !usedIds.has(c.id));
            if (candidates.length === 0) continue;
            const choice = Phaser.Utils.Array.GetRandom(candidates);
            usedIds.add(choice.id);
            picked.push({ ...choice, rarity });
        }
        return picked;
    }

    _clearOverlay() {
        this.overlayObjects.forEach(obj => {
            if (obj && obj.active !== false) obj.destroy();
        });
        this.overlayObjects = [];
        if (this.rerollKeyHandler) {
            this.scene.input.keyboard.off('keydown-R', this.rerollKeyHandler);
            this.rerollKeyHandler = null;
        }
    }

    showUpgradeCards(isReroll = false) {
        const scene = this.scene;
        this._clearOverlay();

        this.isChoosing = true;
        this.canSelect = false;
        scene.physics.pause();

        if (!isReroll) {
            scene.soundManager?.playLevelUp();
        }

        const choices = this._rollChoices();
        const hasJackpot = choices.some(c => c.rarity === 'LEGENDARY' || c.rarity === 'GAMBLE');
        if (hasJackpot) {
            setTimeout(() => scene.soundManager?.playJackpot(), isReroll ? 60 : 240);
        }

        setTimeout(() => {
            this.canSelect = true;
        }, isReroll ? 220 : 450);

        const cam = scene.cameras.main;
        const bg = scene.add.rectangle(cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0.78).setDepth(20).setScrollFactor(0);
        const title = scene.add.text(cam.width / 2, 78, `LEVEL UP! (Lv.${this.level})`, {
            fontSize: '36px',
            fill: '#ffd700',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(21).setScrollFactor(0);
        const subLabel = this.wasMaxSlotsOnLevelUp
            ? '강화 카드를 1개 선택하세요 (최대 슬롯 달성: 치명타 +2% 보너스!)'
            : '강화 카드를 1개 선택하세요 (무기 슬롯 +1)';
        const sub = scene.add.text(cam.width / 2, 118, subLabel, {
            fontSize: '16px',
            fill: this.wasMaxSlotsOnLevelUp ? '#fde047' : '#dddddd'
        }).setOrigin(0.5).setDepth(21).setScrollFactor(0);

        this.overlayObjects.push(bg, title, sub);

        const cardWidth = 215;
        const cardHeight = 250;
        const gap = 22;
        const startX = cam.width / 2 - (cardWidth + gap);

        choices.forEach((choice, idx) => {
            const rCfg = RARITY_CONFIG[choice.rarity] || RARITY_CONFIG.COMMON;
            const x = startX + idx * (cardWidth + gap);
            const y = cam.height / 2 + 5;

            const card = scene.add.rectangle(x, y, cardWidth, cardHeight, rCfg.bg, 0.96)
                .setStrokeStyle(choice.rarity === 'LEGENDARY' || choice.rarity === 'GAMBLE' ? 4 : 3, rCfg.border)
                .setDepth(21)
                .setScrollFactor(0)
                .setInteractive({ useHandCursor: true });

            const badge = scene.add.text(x, y - 96, `[ ${rCfg.label} ]`, {
                fontSize: '14px',
                fill: rCfg.text,
                fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(22).setScrollFactor(0);

            const cTitle = scene.add.text(x, y - 54, choice.title, {
                fontSize: '19px',
                fill: '#ffffff',
                fontStyle: 'bold',
                align: 'center',
                wordWrap: { width: cardWidth - 18 }
            }).setOrigin(0.5).setDepth(22).setScrollFactor(0);

            const cDesc = scene.add.text(x, y + 22, choice.desc, {
                fontSize: '14px',
                fill: '#f1f5f9',
                align: 'center',
                lineSpacing: 6,
                wordWrap: { width: cardWidth - 22 }
            }).setOrigin(0.5).setDepth(22).setScrollFactor(0);

            card.on('pointerover', () => card.setScale(1.05));
            card.on('pointerout', () => card.setScale(1));
            card.on('pointerdown', () => {
                if (!this.canSelect) return;
                choice.apply();
                this.closeUpgradeCards();
            });

            this.overlayObjects.push(card, badge, cTitle, cDesc);
        });

        // 리롤 버튼 (무료 1회 -> 이후 체력 10 소모)
        const canPaidReroll = scene.player.health > 15;
        const isFree = this.freeRerollLeft > 0;
        const canReroll = isFree || canPaidReroll;
        const rerollLabel = isFree
            ? `[R] 카드 다시 뽑기 (무료 1회)`
            : (canPaidReroll ? `[R] 카드 다시 뽑기 (HP -10 소모)` : `[R] 리롤 불가 (HP 부족)`);

        const rerollBtn = scene.add.rectangle(cam.width / 2, cam.height - 85, 310, 42, canReroll ? 0x1e293b : 0x333333, 0.95)
            .setStrokeStyle(2, isFree ? 0x00ff88 : (canPaidReroll ? 0xff6688 : 0x666666))
            .setDepth(21)
            .setScrollFactor(0);
        const rerollText = scene.add.text(cam.width / 2, cam.height - 85, rerollLabel, {
            fontSize: '15px',
            fill: isFree ? '#00ff88' : (canPaidReroll ? '#ff99aa' : '#888888'),
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(22).setScrollFactor(0);

        const triggerReroll = () => {
            if (!this.isChoosing || !this.canSelect || !canReroll) return;
            if (this.freeRerollLeft > 0) {
                this.freeRerollLeft--;
            } else {
                scene.player.health = Math.max(1, scene.player.health - 10);
                scene.uiManager.updateHealthBar(scene.player.health, scene.player.maxHealth);
            }
            scene.soundManager?.playReroll();
            this.showUpgradeCards(true);
        };

        if (canReroll) {
            rerollBtn.setInteractive({ useHandCursor: true });
            rerollBtn.on('pointerover', () => rerollBtn.setScale(1.04));
            rerollBtn.on('pointerout', () => rerollBtn.setScale(1));
            rerollBtn.on('pointerdown', triggerReroll);
            this.rerollKeyHandler = triggerReroll;
            scene.input.keyboard.on('keydown-R', this.rerollKeyHandler);
        }

        this.overlayObjects.push(rerollBtn, rerollText);
    }

    closeUpgradeCards() {
        this._clearOverlay();
        this.isChoosing = false;
        this.scene.uiManager.updateLevel(this.level, this.scene.score, this.nextLevelScore);
        this.scene.physics.resume();
    }
}
