import Phaser from 'phaser';
import { saveManager } from '../systems/SaveManager.js';
import { lobbyOverlay } from '../ui/LobbyOverlay.js';

export default class StartScene extends Phaser.Scene {
    constructor() {
        super('StartScene');
    }

    preload() {
        this.load.image('start_bg', 'assets/images/main_concept_800x600.png');
    }

    create() {
        this.add.image(0, 0, 'start_bg').setOrigin(0, 0).setDepth(-1);

        const centerX = this.cameras.main.width / 2;
        const centerY = this.cameras.main.height / 2;

        // Game Title
        this.add.text(centerX, centerY - 140, 'DOT HUNTER', {
            fontSize: '64px',
            fill: '#fff',
            fontFamily: 'Pixel, Arial, sans-serif',
            stroke: '#000',
            strokeThickness: 6
        }).setOrigin(0.5);

        // 영구 메타 현황 요약 (골드 / 창고 / 최고 기록 / 장착 무기)
        this.metaText = this.add.text(centerX, centerY - 62, '', {
            fontSize: '15px',
            fill: '#fde047',
            fontStyle: 'bold',
            backgroundColor: '#0f172acc',
            padding: { x: 14, y: 8 },
            align: 'center',
            lineSpacing: 4
        }).setOrigin(0.5);

        // Start Game Button
        const startGameText = this.add.text(centerX, centerY + 35, '▶ START GAME', {
            fontSize: '34px',
            fill: '#22c55e',
            fontStyle: 'bold',
            fontFamily: 'Pixel, Arial, sans-serif',
            backgroundColor: '#052e16cc',
            padding: { x: 22, y: 8 }
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });

        startGameText.on('pointerover', () => startGameText.setScale(1.05));
        startGameText.on('pointerout', () => startGameText.setScale(1));
        startGameText.on('pointerdown', () => {
            lobbyOverlay.close();
            const equippedWeapon = saveManager.getEquippedWeapon();
            this.scene.start('GameScene', {
                startStage: this.debugBossMode ? 'boss' : 1,
                equippedWeapon
            });
        });

        // Lobby Vault & Gacha Button
        const vaultBtn = this.add.text(centerX, centerY + 102, '🏛 창고 & 로비 가챠 열기', {
            fontSize: '22px',
            fill: '#fbbf24',
            fontStyle: 'bold',
            backgroundColor: '#1e1b4bdd',
            padding: { x: 18, y: 8 }
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });

        vaultBtn.on('pointerover', () => vaultBtn.setScale(1.04));
        vaultBtn.on('pointerout', () => vaultBtn.setScale(1));
        vaultBtn.on('pointerdown', () => {
            lobbyOverlay.open(() => this.refreshMetaUI());
        });

        // Debug Mode Toggle
        this.debugBossMode = false;
        const debugText = this.add.text(centerX, centerY + 162, 'Debug: Boss Stage OFF', {
            fontSize: '18px',
            fill: '#f87171',
            backgroundColor: '#00000099',
            padding: { x: 10, y: 4 }
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });

        debugText.on('pointerdown', () => {
            this.debugBossMode = !this.debugBossMode;
            debugText.setText(this.debugBossMode ? 'Debug: Boss Stage ON' : 'Debug: Boss Stage OFF');
            debugText.setFill(this.debugBossMode ? '#22c55e' : '#f87171');
        });

        this.refreshMetaUI();
    }

    refreshMetaUI() {
        const st = saveManager.getState();
        const eq = saveManager.getEquippedWeapon();
        const eqText = eq
            ? `출격 장착: [${eq.rarityLabel}] ${eq.label} (DMG ${eq.damage})`
            : '출격 장착: 없음 (랜덤 기본 무기 출격)';
        this.metaText?.setText(
            `💰 ${st.gold}G  |  창고 ${st.vault.length}개  |  최고 Ch.${st.bestChapter}  |  최고점수 ${st.bestScore}\n${eqText}`
        );
    }
}
