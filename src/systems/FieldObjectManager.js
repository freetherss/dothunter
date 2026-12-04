import Phaser from 'phaser';
import ProceduralWeaponGenerator from './ProceduralWeaponGenerator.js';
import { itemMap } from '../config/gameConfig.js';

/**
 * 3200x3200 오픈맵 탐색 도파민 형성체 매니저
 * - 가챠 슬롯머신 (50G, 3릴 회전 모달: 전설 잭팟 / 보물 / 피버 / 저주 미믹 2마리)
 * - 피의 제단 (현재 HP 20% 희생 -> 고정 무기 즉시 오버클럭 or 보물 무기 부여)
 * - 자석 오브 (무료 접촉 -> 맵 전체 드랍 흡인 + 5초 이속 +35%)
 */
export default class FieldObjectManager {
    constructor(scene) {
        this.scene = scene;
        this.objects = [];
        this.promptText = scene.add.text(0, 0, '', {
            fontSize: '13px',
            fontFamily: 'Arial, sans-serif',
            fontStyle: 'bold',
            color: '#fef08a',
            backgroundColor: '#0f172add',
            padding: { x: 8, y: 4 },
            stroke: '#000000',
            strokeThickness: 3
        }).setOrigin(0.5, 1).setDepth(24).setVisible(false);
        this.nearestInteractable = null;
    }

    clearObjects() {
        this.objects.forEach(obj => {
            obj.visuals?.forEach(v => { if (v && v.active !== false) v.destroy(); });
        });
        this.objects = [];
        this.nearestInteractable = null;
        this.promptText?.setVisible(false);
    }

    spawnChapterObjects() {
        this.clearObjects();
        const scene = this.scene;
        const maxW = scene.worldWidth || 3200;
        const maxH = scene.worldHeight || 3200;
        const px = scene.player?.x ?? maxW / 2;
        const py = scene.player?.y ?? maxH / 2;

        const specs = [
            { type: 'slot_machine', cost: 50, color: 0xfbbf24, label: '🎰 SLOT (50G)' },
            { type: 'slot_machine', cost: 50, color: 0xfbbf24, label: '🎰 SLOT (50G)' },
            { type: 'blood_altar', color: 0xe879f9, label: '🩸 피의 제단' },
            { type: 'blood_altar', color: 0xe879f9, label: '🩸 피의 제단' },
            { type: 'magnet_orb', color: 0x22d3ee, label: '🧲 자석 오브' },
            { type: 'magnet_orb', color: 0x22d3ee, label: '🧲 자석 오브' }
        ];

        specs.forEach((spec, idx) => {
            // 첫 슬롯머신과 자석 오브 중 1개는 플레이어 주변 350~620px에 배치해 초반 탐색 재미 보장
            const nearPlayer = idx === 0 || idx === 4;
            let x, y;
            if (nearPlayer) {
                const ang = Phaser.Math.FloatBetween(0, Math.PI * 2);
                const dist = Phaser.Math.Between(360, 620);
                x = Phaser.Math.Clamp(px + Math.cos(ang) * dist, 160, maxW - 160);
                y = Phaser.Math.Clamp(py + Math.sin(ang) * dist, 160, maxH - 160);
            } else {
                x = Phaser.Math.Between(220, maxW - 220);
                y = Phaser.Math.Between(220, maxH - 220);
            }
            this._createObject(x, y, spec);
        });
    }

    _createObject(x, y, spec) {
        const scene = this.scene;
        const aura = scene.add.circle(x, y, 30, spec.color, 0.22)
            .setStrokeStyle(2.5, spec.color, 0.9)
            .setDepth(2);

        let body;
        if (spec.type === 'slot_machine') {
            body = scene.add.rectangle(x, y, 30, 36, 0x1e1b4b, 0.96)
                .setStrokeStyle(2.5, 0xfbbf24, 1)
                .setDepth(3);
        } else if (spec.type === 'blood_altar') {
            body = scene.add.rectangle(x, y, 28, 28, 0x3b0764, 0.96)
                .setRotation(Math.PI / 4)
                .setStrokeStyle(2.5, 0xe879f9, 1)
                .setDepth(3);
        } else {
            body = scene.add.circle(x, y, 14, 0x06b6d4, 0.95)
                .setStrokeStyle(2, 0xffffff, 1)
                .setDepth(3);
        }

        const tag = scene.add.text(x, y + 26, spec.label, {
            fontSize: '11px',
            fontFamily: 'Arial, sans-serif',
            fontStyle: 'bold',
            color: '#ffffff',
            backgroundColor: '#00000099',
            padding: { x: 4, y: 1 }
        }).setOrigin(0.5, 0).setDepth(4);

        scene.tweens.add({
            targets: aura,
            scale: 1.18,
            alpha: 0.12,
            duration: 900,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });

        this.objects.push({
            ...spec,
            x,
            y,
            used: false,
            visuals: [aura, body, tag]
        });
    }

    update() {
        const scene = this.scene;
        if (scene.gameOver || scene.isModalOpen || !scene.player?.active) {
            this.promptText.setVisible(false);
            return;
        }

        const px = scene.player.x;
        const py = scene.player.y;
        let closest = null;
        let minDist = 85;

        for (const obj of this.objects) {
            if (obj.used) continue;
            const d = Phaser.Math.Distance.Between(px, py, obj.x, obj.y);

            // 자석 오브는 접촉(48px) 시 즉시 자동 발동
            if (obj.type === 'magnet_orb' && d <= 48) {
                this._activateMagnetOrb(obj);
                continue;
            }

            if (d < minDist) {
                minDist = d;
                closest = obj;
            }
        }

        this.nearestInteractable = closest;
        if (closest) {
            const msg = closest.type === 'slot_machine'
                ? `[E] 가챠 슬롯머신 (${closest.cost}G | 보유 ${scene.gold}G)`
                : `[E] 피의 제단 봉헌 (HP -20% -> 무기 초월)`;
            this.promptText
                .setText(msg)
                .setPosition(closest.x, closest.y - 34)
                .setVisible(true);
        } else {
            this.promptText.setVisible(false);
        }
    }

    tryInteract() {
        const scene = this.scene;
        if (scene.gameOver || scene.isModalOpen || scene.isFusing || scene.upgradeSystem?.isChoosing) return;
        const obj = this.nearestInteractable;
        if (!obj || obj.used) return;

        if (obj.type === 'slot_machine') {
            if ((scene.gold || 0) < obj.cost) {
                scene.soundManager?.playFail();
                scene.showCenterToast?.(`골드 부족! (필요: ${obj.cost}G / 보유: ${scene.gold}G)`, '#f87171');
                return;
            }
            scene.addGold(-obj.cost);
            this._markUsed(obj);
            this._openSlotMachineModal();
        } else if (obj.type === 'blood_altar') {
            const hpCost = Math.max(10, Math.round(scene.player.health * 0.2));
            if (scene.player.health <= hpCost + 5) {
                scene.soundManager?.playFail();
                scene.showCenterToast?.('체력이 너무 낮아 봉헌할 수 없습니다!', '#f87171');
                return;
            }
            scene.player.health = Math.max(1, scene.player.health - hpCost);
            scene.uiManager?.updateHealthBar(scene.player.health, scene.player.maxHealth);
            this._markUsed(obj);
            this._activateBloodAltar();
        }
    }

    _markUsed(obj) {
        obj.used = true;
        obj.visuals?.forEach(v => { if (v && v.active !== false) v.destroy(); });
        obj.visuals = [];
        this.promptText.setVisible(false);
        this.nearestInteractable = null;
    }

    _activateMagnetOrb(obj) {
        const scene = this.scene;
        this._markUsed(obj);
        scene.soundManager?.playJackpot();
        scene.showCenterToast?.('🧲 자석 오브 발동! 전 맵 드랍 흡인 + 5초 이속 +35%!', '#22d3ee');

        // 맵 전체 바닥 드랍 아이템 고속 흡인
        scene.itemDrops?.children?.each(drop => {
            if (!drop.active) return;
            scene.tweens.add({
                targets: [drop, drop.aura].filter(Boolean),
                x: scene.player.x,
                y: scene.player.y,
                duration: 420,
                ease: 'Cubic.easeIn'
            });
        });

        const bonusSpeed = Math.round(scene.playerSpeed * 0.35);
        scene.playerSpeed += bonusSpeed;
        scene.time.delayedCall(5000, () => {
            if (!scene.gameOver) {
                scene.playerSpeed = Math.max(180, scene.playerSpeed - bonusSpeed);
            }
        });
    }

    _activateBloodAltar() {
        const scene = this.scene;
        scene.soundManager?.playJackpot();
        scene.cameras.main.shake(180, 0.01);

        if (scene.fixedWeapon) {
            scene.fixedWeapon = ProceduralWeaponGenerator.overclockWeapon(scene.fixedWeapon);
            scene.uiManager?.updateWeaponSlots(scene.weaponInventory, scene.maxWeaponSlots, scene.fixedWeapon);
            scene.showCenterToast?.(
                `🩸 피의 제단 응답! [${scene.fixedWeapon.rarityLabel}] ${scene.fixedWeapon.label} 초월!`,
                scene.fixedWeapon.rarityColor || '#e879f9'
            );
        } else {
            const keys = Object.keys(itemMap).filter(k => itemMap[k].type === 'weapon');
            const matA = Phaser.Utils.Array.GetRandom(keys);
            const matB = Phaser.Utils.Array.GetRandom(keys);
            scene.fixedWeapon = ProceduralWeaponGenerator.generate(
                [{ key: matA, rarity: 'treasure' }, { key: matB, rarity: 'treasure' }],
                { forcedRarity: 'treasure' }
            );
            scene.uiManager?.updateWeaponSlots(scene.weaponInventory, scene.maxWeaponSlots, scene.fixedWeapon);
            scene.showCenterToast?.(
                `🩸 피의 제단 축복! [보물] ${scene.fixedWeapon.label} 획득!`,
                '#c084fc'
            );
        }
    }

    _openSlotMachineModal() {
        const scene = this.scene;
        scene.isModalOpen = true;
        scene.physics.pause();

        const cam = scene.cameras.main;
        const cx = cam.width / 2;
        const cy = cam.height / 2;

        // 결과 확률 결정: 777 전설(12%), 보물(28%), 피버(35%), 저주 미믹(25%)
        const r = Math.random();
        let outcome;
        if (r < 0.12) {
            outcome = { id: 'jackpot', symbols: ['7', '7', '7'], color: '#fbbf24', title: '🎰 777 전설 대박 잭팟!!', desc: '전설 등급 무기 즉시 장착 + 100G 페이백!' };
        } else if (r < 0.40) {
            outcome = { id: 'treasure', symbols: ['💎', '💎', '💎'], color: '#c084fc', title: '💎 보물 대성공!', desc: '보물 등급 무기 획득 + 치명타 확률 +5%!' };
        } else if (r < 0.75) {
            outcome = { id: 'fever', symbols: ['⚡', '⚡', '⚡'], color: '#38bdf8', title: '⚡ 전투 피버 타임!', desc: '공격력 +15% · 공속 +8% · HP 30 회복!' };
        } else {
            outcome = { id: 'curse', symbols: ['☠', '☠', '☠'], color: '#f87171', title: '☠ 저주의 룰렛!', desc: 'HP -12 대신 황금 미믹 2마리 즉시 소환! (격파 시 6무기!)' };
        }

        const ui = [];
        const overlay = scene.add.rectangle(cx, cy, cam.width, cam.height, 0x000000, 0.78).setDepth(26).setScrollFactor(0);
        const box = scene.add.rectangle(cx, cy, 480, 270, 0x111827, 0.97)
            .setStrokeStyle(4, 0xfbbf24, 1)
            .setDepth(27)
            .setScrollFactor(0);
        const header = scene.add.text(cx, cy - 96, '🎰 LUCKY GACHA SLOT MACHINE 🎰', {
            fontSize: '20px',
            fill: '#fbbf24',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(28).setScrollFactor(0);

        const reelPool = ['7', '💎', '⚡', '☠', '★', '🔥'];
        const reels = [-100, 0, 100].map(ox => {
            const rBox = scene.add.rectangle(cx + ox, cy - 18, 76, 76, 0x1e293b, 1)
                .setStrokeStyle(3, 0x94a3b8, 1)
                .setDepth(28)
                .setScrollFactor(0);
            const rTxt = scene.add.text(cx + ox, cy - 18, '?', {
                fontSize: '36px',
                fill: '#ffffff',
                fontStyle: 'bold'
            }).setOrigin(0.5).setDepth(29).setScrollFactor(0);
            ui.push(rBox, rTxt);
            return rTxt;
        });

        const resultTitle = scene.add.text(cx, cy + 52, '릴 회전 중...', {
            fontSize: '19px',
            fill: '#e2e8f0',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(28).setScrollFactor(0);
        const resultDesc = scene.add.text(cx, cy + 88, '', {
            fontSize: '14px',
            fill: '#cbd5e1',
            align: 'center'
        }).setOrigin(0.5).setDepth(28).setScrollFactor(0);

        ui.push(overlay, box, header, resultTitle, resultDesc);

        let tick = 0;
        const maxTicks = 15;
        scene.time.addEvent({
            delay: 75,
            repeat: maxTicks - 1,
            callback: () => {
                tick++;
                scene.soundManager?.playGachaTick();
                if (tick < 7) reels[0].setText(Phaser.Utils.Array.GetRandom(reelPool));
                else reels[0].setText(outcome.symbols[0]);

                if (tick < 11) reels[1].setText(Phaser.Utils.Array.GetRandom(reelPool));
                else reels[1].setText(outcome.symbols[1]);

                if (tick < maxTicks) reels[2].setText(Phaser.Utils.Array.GetRandom(reelPool));
                else {
                    reels[2].setText(outcome.symbols[2]);
                    resultTitle.setText(outcome.title).setColor(outcome.color);
                    resultDesc.setText(`${outcome.desc}\n[클릭하여 계속]`);

                    if (outcome.id === 'curse') scene.soundManager?.playFail();
                    else scene.soundManager?.playJackpot();

                    this._applySlotOutcome(outcome);

                    overlay.setInteractive({ useHandCursor: true }).once('pointerdown', () => {
                        ui.forEach(o => { if (o && o.active !== false) o.destroy(); });
                        scene.isModalOpen = false;
                        scene.physics.resume();
                    });
                }
            }
        });
    }

    _applySlotOutcome(outcome) {
        const scene = this.scene;
        const keys = Object.keys(itemMap).filter(k => itemMap[k].type === 'weapon');

        if (outcome.id === 'jackpot') {
            scene.addGold(100);
            const w = ProceduralWeaponGenerator.generate(
                [{ key: Phaser.Utils.Array.GetRandom(keys), rarity: 'legendary' }, { key: Phaser.Utils.Array.GetRandom(keys), rarity: 'legendary' }],
                { forcedRarity: 'legendary' }
            );
            scene.fixedWeapon = w;
            scene.uiManager?.updateWeaponSlots(scene.weaponInventory, scene.maxWeaponSlots, scene.fixedWeapon);
            scene.cameras.main.shake(220, 0.012);
        } else if (outcome.id === 'treasure') {
            scene.critChance = Math.min(0.85, (scene.critChance || 0.12) + 0.05);
            scene.dropItem(scene.player.x + 42, scene.player.y, Phaser.Utils.Array.GetRandom(keys), 'treasure');
        } else if (outcome.id === 'fever') {
            if (scene.upgradeSystem) {
                scene.upgradeSystem.damageMultiplier = Number((scene.upgradeSystem.damageMultiplier + 0.15).toFixed(2));
                scene.upgradeSystem.cooldownMultiplier = Math.max(0.45, Number((scene.upgradeSystem.cooldownMultiplier * 0.92).toFixed(3)));
            }
            scene.player.health = Math.min(scene.player.maxHealth, scene.player.health + 30);
            scene.uiManager?.updateHealthBar(scene.player.health, scene.player.maxHealth);
        } else if (outcome.id === 'curse') {
            scene.player.health = Math.max(1, scene.player.health - 12);
            scene.uiManager?.updateHealthBar(scene.player.health, scene.player.maxHealth);
            scene.stageManager?.spawnGoldenMimic();
            scene.stageManager?.spawnGoldenMimic();
        }
    }
}
