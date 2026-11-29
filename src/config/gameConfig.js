// --- Item Setup ---
export const itemMap = {
    'sword': { frame: 0, type: 'weapon' },
    'gun': { frame: 1, type: 'weapon' },
    'magic': { frame: 2, type: 'weapon' },
    'potion': { frame: 3, type: 'heal' }
};

// --- Weapon Stats ---
export const weaponStats = {
    'gun': { damage: 1 },
    'sword': { damage: 2 },
    'magic': { damage: 1 }
};

// --- Monster Setup ---
export const monsterStats = {
    'monster1_image': { hp: 1, score: 10 },
    'monster2_image': { hp: 2, score: 20 },
    'monster3_image': { hp: 3, score: 30 },
    'monster4_image': { hp: 4, score: 40 }
};

// --- Boss Stats ---
export const bossStats = {
    'boss1': { frame: 0, hp: 100, score: 1000, moveSpeed: 100 },
    'boss2': { frame: 1, hp: 120, score: 1200, moveSpeed: 120 },
    'boss3': { frame: 2, hp: 150, score: 1500, moveSpeed: 150 },
    'boss4': { frame: 3, hp: 200, score: 2000, moveSpeed: 200 }
};

// --- Stage Configuration ---
export const stageConfig = {
    1: { killTarget: 10, timeLimit: 180, monsterSpawnRate: 2000, monsterTypes: ['monster1_image'] },
    2: { killTarget: 15, timeLimit: 180, monsterSpawnRate: 1500, monsterTypes: ['monster1_image', 'monster2_image'] },
    3: { killTarget: 20, timeLimit: 180, monsterSpawnRate: 1000, monsterTypes: ['monster2_image', 'monster3_image'] },
    'boss': { killTarget: 1, timeLimit: 300, monsterSpawnRate: 0, monsterTypes: ['boss1'] } // Now references bossStats
};
