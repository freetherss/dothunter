import Phaser from 'phaser';

export default class StartScene extends Phaser.Scene {
    constructor() {
        super('StartScene');
    }

    preload() {
        this.load.image('start_bg', 'assets/images/main_concept_800x600.png');
    }

    create() {
        // Add background image
        this.add.image(0, 0, 'start_bg').setOrigin(0, 0).setDepth(-1);

        const centerX = this.cameras.main.width / 2;
        const centerY = this.cameras.main.height / 2;

        // Game Title
        this.add.text(centerX, centerY - 100, 'DOT HUNTER', {
            fontSize: '64px',
            fill: '#fff',
            fontFamily: 'Pixel, Arial, sans-serif' // 폰트 필요 시 추가
        }).setOrigin(0.5);

        // Start Game Button/Text
        const startGameText = this.add.text(centerX, centerY + 50, 'START GAME', {
            fontSize: '32px',
            fill: '#0f0',
            fontFamily: 'Pixel, Arial, sans-serif'
        }).setOrigin(0.5).setInteractive();

        // Add pointer over/out effects for visual feedback
        startGameText.on('pointerover', () => { startGameText.setFill('#00ff00'); });
        startGameText.on('pointerout', () => { startGameText.setFill('#0f0'); });
        
        // Start Game on click
        startGameText.on('pointerdown', () => {
            this.scene.start('GameScene', this.debugBossMode ? { startStage: 'boss' } : {});
        });

        // Debug Mode Toggle
        this.debugBossMode = false;
        const debugText = this.add.text(centerX, centerY + 100, 'Debug: Boss Stage OFF', {
            fontSize: '24px',
            fill: '#f00', // Red for OFF
            fontFamily: 'Pixel, Arial, sans-serif'
        }).setOrigin(0.5).setInteractive();

        debugText.on('pointerdown', () => {
            this.debugBossMode = !this.debugBossMode;
            if (this.debugBossMode) {
                debugText.setText('Debug: Boss Stage ON');
                debugText.setFill('#0f0'); // Green for ON
            } else {
                debugText.setText('Debug: Boss Stage OFF');
                debugText.setFill('#f00'); // Red for OFF
            }
        });
    }
}
