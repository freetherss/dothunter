// --- Item Setup ---
export const itemMap = {
    'gun': { sheet: 'weapon_sprites', frame: 0, type: 'weapon', tint: 0xffffff },
    'sword': { sheet: 'weapon_sprites', frame: 1, type: 'weapon', tint: 0xffffff },
    'magic': { sheet: 'weapon_sprites', frame: 2, type: 'weapon', tint: 0xffffff },
    'shotgun': { sheet: 'weapon_sprites', frame: 3, type: 'weapon', tint: 0xffffff },
    'smg': { sheet: 'weapon_sprites', frame: 4, type: 'weapon', tint: 0xffffff },
    'sniper': { sheet: 'weapon_sprites', frame: 5, type: 'weapon', tint: 0xffffff },
    'boomerang': { sheet: 'weapon_sprites', frame: 6, type: 'weapon', tint: 0xffffff },
    'flamethrower': { sheet: 'weapon_sprites', frame: 7, type: 'weapon', tint: 0xffffff },
    'lightning': { sheet: 'weapon_sprites', frame: 8, type: 'weapon', tint: 0xffffff },
    'bomb': { sheet: 'weapon_sprites', frame: 9, type: 'weapon', tint: 0xffffff },
    'potion': { sheet: 'item_sprites', frame: 3, type: 'heal', tint: 0xffffff }
};

// --- Weapon Stats ---
export const weaponStats = {
    'gun': { damage: 1, cooldown: 250, label: '권총' },
    'sword': { damage: 2, cooldown: 350, label: '대검' },
    'magic': { damage: 1, cooldown: 400, label: '마법봉' },
    'shotgun': { damage: 1, cooldown: 550, label: '산탄총' },
    'smg': { damage: 0.7, cooldown: 90, label: '기관단총' },
    'sniper': { damage: 5, cooldown: 900, label: '저격총' },
    'boomerang': { damage: 2, cooldown: 500, label: '부메랑' },
    'flamethrower': { damage: 0.5, cooldown: 80, label: '화염방사기' },
    'lightning': { damage: 2, cooldown: 600, label: '번개지팡이' },
    'bomb': { damage: 4, cooldown: 800, label: '폭탄' },
    'gunblade': { damage: 2, cooldown: 300, label: '건블레이드' },
    'arcane_rifle': { damage: 2, cooldown: 280, label: '아케인라이플' },
    'rune_blade': { damage: 3, cooldown: 350, label: '룬블레이드' },
    'railgun_scatter': { damage: 3, cooldown: 550, label: '레일스캐터' },
    'napalm_launcher': { damage: 3, cooldown: 450, label: '네이팜런처' }
};

// --- Weapon Combinations ---
export const weaponCombinations = {
    'gun+sword': 'gunblade',
    'sword+gun': 'gunblade',
    'gun+magic': 'arcane_rifle',
    'magic+gun': 'arcane_rifle',
    'sword+magic': 'rune_blade',
    'magic+sword': 'rune_blade',
    'shotgun+sniper': 'railgun_scatter',
    'sniper+shotgun': 'railgun_scatter',
    'flamethrower+bomb': 'napalm_launcher',
    'bomb+flamethrower': 'napalm_launcher'
};

// --- Monster Setup ---
export const monsterStats = {
    'monster1_image': { hp: 1, score: 10, moveSpeed: 100, aiType: 'chase' },
    'monster2_image': { hp: 2, score: 20, moveSpeed: 120, aiType: 'dash' },
    'monster3_image': { hp: 3, score: 30, moveSpeed: 90, aiType: 'ranged' },
    'monster4_image': { hp: 4, score: 40, moveSpeed: 75, aiType: 'tank' },
    'monster_beach': { hp: 2, score: 25, moveSpeed: 125, aiType: 'dash' },
    'monster_lava': { hp: 4, score: 40, moveSpeed: 85, aiType: 'tank' },
    'monster_space': { hp: 3, score: 45, moveSpeed: 115, aiType: 'ranged' },
    'monster_diamond': { hp: 5, score: 60, moveSpeed: 105, aiType: 'ranged' }
};

// --- Boss Stats ---
export const bossStats = {
    'boss1': { name: '센티피드 로드', frame: 0, hp: 100, score: 1000, moveSpeed: 100, attackPatterns: ['circle', 'aimed'] },
    'boss2': { name: '세이렌 퀸', frame: 1, hp: 130, score: 1300, moveSpeed: 120, attackPatterns: ['spread', 'circle'] },
    'boss3': { name: '마그마 드래곤', frame: 2, hp: 160, score: 1600, moveSpeed: 145, attackPatterns: ['aimed', 'spread', 'circle'] },
    'boss4': { name: '코스믹 인베이더', frame: 3, hp: 200, score: 2000, moveSpeed: 165, attackPatterns: ['circle', 'spread', 'aimed'] },
    'boss5': { name: '다이아몬드 드래곤', frame: 2, hp: 260, score: 3000, moveSpeed: 185, attackPatterns: ['circle', 'spread', 'aimed'] }
};

// --- Stage Configuration ---
export const stageConfig = {
    1: { themeName: '초원', bgKey: 'bg_grass', killTarget: 10, timeLimit: 180, monsterSpawnRate: 2000, monsterTypes: ['monster1_image', 'monster2_image'], bossKey: 'boss1' },
    2: { themeName: '해안가', bgKey: 'bg_beach', killTarget: 14, timeLimit: 180, monsterSpawnRate: 1600, monsterTypes: ['monster_beach', 'monster2_image'], bossKey: 'boss2' },
    3: { themeName: '용암지대', bgKey: 'bg_lava', killTarget: 18, timeLimit: 180, monsterSpawnRate: 1300, monsterTypes: ['monster_lava', 'monster3_image'], bossKey: 'boss3' },
    4: { themeName: '우주', bgKey: 'game_bg', killTarget: 22, timeLimit: 180, monsterSpawnRate: 1100, monsterTypes: ['monster_space', 'monster3_image'], bossKey: 'boss4' },
    5: { themeName: '다이아몬드 행성', bgKey: 'bg_diamond', killTarget: 25, timeLimit: 200, monsterSpawnRate: 950, monsterTypes: ['monster_diamond', 'monster4_image'], bossKey: 'boss5' },
    'boss': { themeName: '보스전', bgKey: 'game_bg', killTarget: 1, timeLimit: 300, monsterSpawnRate: 0, monsterTypes: ['boss1'], bossKey: 'boss1' }
};
