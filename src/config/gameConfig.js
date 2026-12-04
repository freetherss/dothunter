// --- Item Setup ---
// 프레임 번호는 assets/images/weapons.png (32x32) 시각 검증 결과와 1:1 매칭
export const itemMap = {
    'shuriken': { sheet: 'weapon_sprites', frame: 1345, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'bow': { sheet: 'weapon_sprites', frame: 961, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'crossbow': { sheet: 'weapon_sprites', frame: 1348, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'sword': { sheet: 'weapon_sprites', frame: 272, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'magic': { sheet: 'weapon_sprites', frame: 960, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'boomerang': { sheet: 'weapon_sprites', frame: 337, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'flamethrower': { sheet: 'weapon_sprites', frame: 977, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'lightning': { sheet: 'weapon_sprites', frame: 982, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'bomb': { sheet: 'weapon_sprites', frame: 995, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'axe': { sheet: 'weapon_sprites', frame: 643, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'spear': { sheet: 'weapon_sprites', frame: 1347, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'hammer': { sheet: 'weapon_sprites', frame: 4, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'dagger': { sheet: 'weapon_sprites', frame: 1344, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'gun': { sheet: 'weapon_sprites', frame: 300, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'shotgun': { sheet: 'weapon_sprites', frame: 660, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'smg': { sheet: 'weapon_sprites', frame: 1346, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'sniper': { sheet: 'weapon_sprites', frame: 277, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'laser_gun': { sheet: 'weapon_sprites', frame: 980, type: 'weapon', tint: 0xffffff, minStage: 1 },
    'potion': { sheet: 'item_sprites', frame: 3, type: 'heal', tint: 0xffffff, minStage: 1 }
};

// --- Weapon Stats (10배 정수 스케일 + 저연사 무기 쿨타임 개선) ---
export const weaponStats = {
    'shuriken': { damage: 12, cooldown: 210, label: '투척단검' },
    'bow': { damage: 20, cooldown: 320, label: '루비완드' },
    'crossbow': { damage: 32, cooldown: 400, label: '관통카타나' },
    'sword': { damage: 22, cooldown: 330, label: '대검' },
    'magic': { damage: 14, cooldown: 360, label: '마법봉' },
    'boomerang': { damage: 20, cooldown: 420, label: '회전곡검' },
    'flamethrower': { damage: 7, cooldown: 80, label: '화염지팡이' },
    'lightning': { damage: 24, cooldown: 440, label: '번개지팡이' },
    'bomb': { damage: 44, cooldown: 580, label: '폭발지팡이' },
    'axe': { damage: 30, cooldown: 420, label: '전투도끼' },
    'spear': { damage: 26, cooldown: 340, label: '빙결단검' },
    'hammer': { damage: 46, cooldown: 520, label: '전투망치' },
    'dagger': { damage: 10, cooldown: 140, label: '흑철단검' },
    'gun': { damage: 26, cooldown: 200, label: '황금마검' },
    'shotgun': { damage: 24, cooldown: 440, label: '파괴도끼' },
    'smg': { damage: 15, cooldown: 80, label: '신속단검' },
    'sniper': { damage: 85, cooldown: 560, label: '관통성검' },
    'laser_gun': { damage: 40, cooldown: 340, label: '광선지팡이' },
    'gunblade': { damage: 24, cooldown: 300, label: '건블레이드' },
    'arcane_rifle': { damage: 24, cooldown: 280, label: '아케인라이플' },
    'rune_blade': { damage: 32, cooldown: 350, label: '룬블레이드' },
    'railgun_scatter': { damage: 32, cooldown: 500, label: '레일스캐터' },
    'napalm_launcher': { damage: 34, cooldown: 420, label: '네이팜런처' }
};

// --- Weapon Combinations ---
export const weaponCombinations = {
    'crossbow+bomb': 'shotgun',
    'bomb+crossbow': 'shotgun',
    'bow+lightning': 'sniper',
    'lightning+bow': 'sniper',
    'shuriken+flamethrower': 'smg',
    'flamethrower+shuriken': 'smg',
    'bow+magic': 'gun',
    'magic+bow': 'gun',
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

// --- Monster Setup (초반 생존성 + 중후반 DPS 성장 체감 리밸런싱) ---
export const monsterStats = {
    'monster1_image': { hp: 20, score: 10, moveSpeed: 100, aiType: 'chase' },
    'monster2_image': { hp: 30, score: 20, moveSpeed: 120, aiType: 'dash' },
    'monster3_image': { hp: 45, score: 30, moveSpeed: 90, aiType: 'ranged' },
    'monster4_image': { hp: 65, score: 40, moveSpeed: 75, aiType: 'tank' },
    'monster_beach': { hp: 110, score: 25, moveSpeed: 125, aiType: 'dash' },
    'monster_lava': { hp: 280, score: 40, moveSpeed: 85, aiType: 'tank' },
    'monster_space': { hp: 520, score: 45, moveSpeed: 115, aiType: 'ranged' },
    'monster_diamond': { hp: 950, score: 60, moveSpeed: 105, aiType: 'ranged' },
    // Stage 1: 초원 (16 ~ 34) - 1-1 기본 무기로 1~2방 쾌적
    'green-slime': { hp: 16, score: 10, moveSpeed: 95, aiType: 'chase', scale: 1.35 },
    'tiny-goblin': { hp: 20, score: 15, moveSpeed: 112, aiType: 'dash', scale: 1.35 },
    'goblin-archer': { hp: 24, score: 20, moveSpeed: 90, aiType: 'ranged', scale: 1.35 },
    'mushroom-creature': { hp: 34, score: 20, moveSpeed: 82, aiType: 'tank', scale: 1.35 },
    'giant-rat': { hp: 18, score: 12, moveSpeed: 125, aiType: 'dash', scale: 1.35 },
    // Stage 2: 해안가 (95 ~ 175) - 첫 합체 무기 체감 구간
    'blue-slime': { hp: 95, score: 20, moveSpeed: 105, aiType: 'chase', scale: 1.35 },
    'sand-worm': { hp: 130, score: 25, moveSpeed: 115, aiType: 'dash', scale: 1.35 },
    'mud-golem': { hp: 175, score: 35, moveSpeed: 75, aiType: 'tank', scale: 1.35 },
    'ice-bat': { hp: 105, score: 25, moveSpeed: 135, aiType: 'dash', scale: 1.35 },
    'frost-eye': { hp: 140, score: 30, moveSpeed: 95, aiType: 'ranged', scale: 1.35 },
    // Stage 3: 용암지대 (240 ~ 400)
    'red-slime': { hp: 240, score: 30, moveSpeed: 110, aiType: 'chase', scale: 1.35 },
    'fire-imp': { hp: 290, score: 35, moveSpeed: 125, aiType: 'ranged', scale: 1.35 },
    'fire-bat': { hp: 260, score: 30, moveSpeed: 140, aiType: 'dash', scale: 1.35 },
    'lava-worm': { hp: 400, score: 45, moveSpeed: 85, aiType: 'tank', scale: 1.35 },
    'tiny-demon': { hp: 330, score: 45, moveSpeed: 120, aiType: 'ranged', scale: 1.35 },
    // Stage 4: 우주 (480 ~ 780)
    'floating-eye': { hp: 480, score: 40, moveSpeed: 115, aiType: 'ranged', scale: 1.35 },
    'shadow-eye': { hp: 560, score: 45, moveSpeed: 120, aiType: 'ranged', scale: 1.35 },
    'shadow-ghost': { hp: 540, score: 45, moveSpeed: 135, aiType: 'dash', scale: 1.35 },
    'angry-spirit': { hp: 640, score: 50, moveSpeed: 130, aiType: 'chase', scale: 1.35 },
    'tiny-lich': { hp: 780, score: 55, moveSpeed: 95, aiType: 'ranged', scale: 1.35 },
    // Stage 5: 다이아몬드 행성 (850 ~ 1,350)
    'crystal-golem': { hp: 1200, score: 65, moveSpeed: 80, aiType: 'tank', scale: 1.45 },
    'crystal-spider': { hp: 850, score: 55, moveSpeed: 140, aiType: 'dash', scale: 1.35 },
    'metal-slime': { hp: 960, score: 70, moveSpeed: 125, aiType: 'chase', scale: 1.35 },
    'mimic-chest': { hp: 1100, score: 75, moveSpeed: 105, aiType: 'tank', scale: 1.35 },
    'stone-golem': { hp: 1350, score: 65, moveSpeed: 75, aiType: 'tank', scale: 1.45 }
};

// --- Boss Stats (모듈형 기믹 조합) ---
export const bossStats = {
    'boss1': { name: '센티피드 로드', frame: 0, hp: 3200, score: 1000, moveSpeed: 105, modules: ['charge_dash', 'ring_burst'] },
    'boss2': { name: '세이렌 퀸', frame: 1, hp: 5200, score: 1300, moveSpeed: 120, modules: ['spiral_barrage', 'gravity_nova', 'ring_burst'] },
    'boss3': { name: '마그마 드래곤', frame: 2, hp: 7800, score: 1600, moveSpeed: 140, modules: ['meteor_zone', 'gaster_laser', 'charge_dash'] },
    'boss4': { name: '코스믹 인베이더', frame: 3, hp: 10800, score: 2000, moveSpeed: 155, modules: ['gaster_laser', 'gravity_nova', 'spiral_barrage'] },
    'boss5': { name: '다이아몬드 드래곤', frame: 2, hp: 14000, score: 3000, moveSpeed: 170, modules: ['gaster_laser', 'meteor_zone', 'charge_dash', 'minion_summon'] }
};

// --- Stage Configuration ---
export const stageConfig = {
    1: { themeName: '초원', bgKey: 'bg_grass', killTarget: 65, timeLimit: 180, monsterSpawnRate: 920, spawnBatch: 2, monsterTypes: ['green-slime', 'tiny-goblin', 'goblin-archer', 'mushroom-creature', 'giant-rat'], bossKey: 'boss1' },
    2: { themeName: '해안가', bgKey: 'bg_beach', killTarget: 100, timeLimit: 180, monsterSpawnRate: 680, spawnBatch: 4, monsterTypes: ['blue-slime', 'sand-worm', 'mud-golem', 'ice-bat', 'frost-eye'], bossKey: 'boss2' },
    3: { themeName: '용암지대', bgKey: 'bg_lava', killTarget: 130, timeLimit: 180, monsterSpawnRate: 620, spawnBatch: 5, monsterTypes: ['red-slime', 'fire-imp', 'fire-bat', 'lava-worm', 'tiny-demon'], bossKey: 'boss3' },
    4: { themeName: '우주', bgKey: 'game_bg', killTarget: 160, timeLimit: 180, monsterSpawnRate: 560, spawnBatch: 6, monsterTypes: ['floating-eye', 'shadow-eye', 'shadow-ghost', 'angry-spirit', 'tiny-lich'], bossKey: 'boss4' },
    5: { themeName: '다이아몬드 행성', bgKey: 'bg_diamond', killTarget: 200, timeLimit: 200, monsterSpawnRate: 500, spawnBatch: 7, monsterTypes: ['crystal-golem', 'crystal-spider', 'metal-slime', 'mimic-chest', 'stone-golem'], bossKey: 'boss5' },
    'boss': { themeName: '보스전', bgKey: 'game_bg', killTarget: 1, timeLimit: 300, monsterSpawnRate: 0, spawnBatch: 0, monsterTypes: ['boss1'], bossKey: 'boss1' }
};
