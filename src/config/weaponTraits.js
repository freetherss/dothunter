// 4등급 무기 체계 (보통 / 희귀 / 보물 / 전설) 및 26종 특성 정의 모듈
// Milestone 4 로비/창고(SaveManager)와 1:1 호환되는 단일 데이터 기준

export const RARITY_ORDER = ['common', 'rare', 'treasure', 'legendary'];

export const WEAPON_RARITIES = {
    common: {
        id: 'common',
        label: '보통',
        color: '#cbd5e1',
        hex: 0xcbd5e1,
        maxTraitSlots: 1,
        damageMult: 1.0,
        dropWeight: 55
    },
    rare: {
        id: 'rare',
        label: '희귀',
        color: '#38bdf8',
        hex: 0x38bdf8,
        maxTraitSlots: 2,
        damageMult: 1.25,
        dropWeight: 30
    },
    treasure: {
        id: 'treasure',
        label: '보물',
        color: '#c084fc',
        hex: 0xc084fc,
        maxTraitSlots: 3,
        damageMult: 1.55,
        dropWeight: 12
    },
    legendary: {
        id: 'legendary',
        label: '전설',
        color: '#fbbf24',
        hex: 0xfbbf24,
        maxTraitSlots: 4,
        damageMult: 2.0,
        dropWeight: 3
    }
};

// 6개 카테고리 총 26종 무기 특성
// excludes: 상호 배타 특성 (유도+폭발 수렴 방지)
// disallowedForms: 어울리지 않는 무기 형태 제외
export const WEAPON_TRAITS = [
    // 1. 궤적/탄도 (6종)
    { id: 'homing', label: '유도', category: 'trajectory', weight: 0.65, excludes: ['explodeOnHit'], disallowedForms: ['sword', 'laser', 'orbit', 'lightning'] },
    { id: 'pierce', label: '관통', category: 'trajectory', weight: 1.0 },
    { id: 'bounce', label: '도탄', category: 'trajectory', weight: 1.0, disallowedForms: ['laser', 'lightning', 'orbit'] },
    { id: 'chaosSpread', label: '난사', category: 'trajectory', weight: 0.9 },
    { id: 'spiral', label: '나선궤도', category: 'trajectory', weight: 1.0, disallowedForms: ['laser', 'lightning', 'orbit', 'sword'] },
    { id: 'backshot', label: '후방사격', category: 'trajectory', weight: 1.0, disallowedForms: ['orbit', 'lightning'] },

    // 2. 타격/폭발 (5종)
    { id: 'explodeOnHit', label: '폭발', category: 'impact', weight: 0.7, excludes: ['homing'] },
    { id: 'splitOnHit', label: '분열', category: 'impact', weight: 1.0 },
    { id: 'knockback', label: '충격파', category: 'impact', weight: 1.0 },
    { id: 'critMastery', label: '급소강타', category: 'impact', weight: 1.1 },
    { id: 'execute', label: '처형', category: 'impact', weight: 1.0 },

    // 3. 원소/상태이상 (5종)
    { id: 'chainLightning', label: '감전', category: 'elemental', weight: 1.0 },
    { id: 'chill', label: '빙결', category: 'elemental', weight: 1.0 },
    { id: 'burn', label: '화상', category: 'elemental', weight: 1.1 },
    { id: 'poison', label: '맹독', category: 'elemental', weight: 1.1 },
    { id: 'acidZone', label: '부식장판', category: 'elemental', weight: 1.0 },

    // 4. 소환/오브젝트 (3종)
    { id: 'miniTurret', label: '포탑소환', category: 'summon', weight: 0.95 },
    { id: 'orbitBlade', label: '호위검', category: 'summon', weight: 1.0 },
    { id: 'blackhole', label: '중력구', category: 'summon', weight: 0.95 },

    // 5. 템포/스케일 (4종)
    { id: 'rapidFire', label: '속사', category: 'tempo', weight: 1.0 },
    { id: 'giant', label: '거대화', category: 'tempo', weight: 1.0 },
    { id: 'doubleCast', label: '연속시전', category: 'tempo', weight: 1.05 },
    { id: 'overdrive', label: '과부하', category: 'tempo', weight: 1.05 },

    // 6. 유틸/리스크 (3종)
    { id: 'lifesteal', label: '흡혈', category: 'utility', weight: 0.9 },
    { id: 'berserk', label: '광전사', category: 'utility', weight: 1.0 },
    { id: 'wealth', label: '황금탐욕', category: 'utility', weight: 0.95 }
];

export const TRAIT_MAP = new Map(WEAPON_TRAITS.map(t => [t.id, t]));

export function getRarityInfo(rarityId = 'common') {
    return WEAPON_RARITIES[rarityId] || WEAPON_RARITIES.common;
}

export function getRarityRank(rarityId = 'common') {
    const idx = RARITY_ORDER.indexOf(rarityId);
    return idx >= 0 ? idx : 0;
}

export function promoteRarity(rarityId = 'common', steps = 1) {
    const nextIdx = Math.min(RARITY_ORDER.length - 1, getRarityRank(rarityId) + steps);
    return RARITY_ORDER[nextIdx];
}

/**
 * 스테이지 진행도 및 보너스(미믹/보스 등)에 따라 4등급 중 하나를 가중치 롤링
 */
export function rollDropRarity(stageNumber = 1, { minRarity = 'common', luckBonus = 0 } = {}) {
    const stageBoost = Math.max(0, (typeof stageNumber === 'number' ? stageNumber : 3) - 1);
    const weights = {
        common: Math.max(18, WEAPON_RARITIES.common.dropWeight - stageBoost * 6 - luckBonus * 20),
        rare: WEAPON_RARITIES.rare.dropWeight + stageBoost * 2 + luckBonus * 8,
        treasure: WEAPON_RARITIES.treasure.dropWeight + stageBoost * 3 + luckBonus * 8,
        legendary: WEAPON_RARITIES.legendary.dropWeight + stageBoost * 1.5 + luckBonus * 6
    };

    const minRank = getRarityRank(minRarity);
    const candidates = RARITY_ORDER.filter((_, idx) => idx >= minRank);
    const total = candidates.reduce((sum, id) => sum + weights[id], 0);
    let roll = Math.random() * total;
    for (const id of candidates) {
        roll -= weights[id];
        if (roll <= 0) return id;
    }
    return candidates[candidates.length - 1];
}

/**
 * 무기 형태(baseForm)와 기존 특성(existingTraits)을 기준으로
 * 상호 배타 규칙 및 형태 호환성을 만족하는 후보 특성 목록 반환
 */
export function getEligibleTraits(baseForm = 'bullet', existingTraits = []) {
    const existingSet = new Set(existingTraits);
    const excludedSet = new Set();

    for (const id of existingSet) {
        const info = TRAIT_MAP.get(id);
        if (info?.excludes) {
            info.excludes.forEach(ex => excludedSet.add(ex));
        }
    }

    return WEAPON_TRAITS.filter(trait => {
        if (existingSet.has(trait.id)) return false;
        if (excludedSet.has(trait.id)) return false;
        if (trait.disallowedForms?.includes(baseForm)) return false;
        if (trait.excludes?.some(ex => existingSet.has(ex))) return false;
        return true;
    });
}

/**
 * 가중치 기반 랜덤 특성 1개 선택
 */
export function pickWeightedTrait(candidates = []) {
    if (!candidates.length) return null;
    const total = candidates.reduce((sum, t) => sum + (t.weight ?? 1), 0);
    let roll = Math.random() * total;
    for (const t of candidates) {
        roll -= (t.weight ?? 1);
        if (roll <= 0) return t;
    }
    return candidates[candidates.length - 1];
}
