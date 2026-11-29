import Phaser from 'phaser';
import StartScene from './scenes/StartScene.js';
import GameScene from './scenes/GameScene.js';

// Phaser 게임의 주요 설정을 정의합니다.
const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: 800,
    height: 600,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false
        }
    },
    scene: [StartScene, GameScene]
};

// 설정(config)을 바탕으로 새로운 Phaser 게임 인스턴스를 생성합니다.
const game = new Phaser.Game(config);
