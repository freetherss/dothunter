import { weaponStats, weaponCombinations } from '../config/gameConfig.js';
import { WEAPON_FRAMES, ALL_WEAPON_FRAMES } from '../config/weaponFrames.js';
import {
    RARITY_ORDER,
    WEAPON_RARITIES,
    WEAPON_TRAITS,
    TRAIT_MAP,
    getRarityInfo,
    getRarityRank,
    promoteRarity,
    getEligibleTraits,
    pickWeightedTrait
} from '../config/weaponTraits.js';

function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr) {
    if (!arr || arr.length === 0) return null;
    return arr[Math.floor(Math.random() * arr.length)];
}

function randomBrightHex(min = 140, max = 255) {
    const r = randInt(min, max);
    const g = randInt(min, max);
    const b = randInt(min, max);
    return (r << 16) | (g << 8) | b;
}

function createUid() {
    return `wpn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * 4등급(보통/희귀/보물/전설) 단일 WeaponInstance 생성 및 누적 합체/승급/재련 생성기
 * - 등급별 특성 슬롯 상한(1~4칸)과 상호 배타 규칙으로 유도+폭발 수렴을 차단
 * - Milestone 4 로비/창고(SaveManager)와 1:1 호환되는 JSON 스키마 출력
 */
export default class ProceduralWeaponGenerator {
    static BASE_FORMS = ['spread', 'bullet', 'boomerang', 'flame', 'bomb', 'sword', 'lightning', 'orbit', 'laser'];
    static TRAITS = WEAPON_TRAITS;

    static WEAPON_DNA = {
        shuriken: { baseForm: 'boomerang', trait: 'rapidFire', iconCategory: 'axe' },
        bow: { baseForm: 'bullet', trait: 'critMastery', iconCategory: 'spear' },
        crossbow: { baseForm: 'laser', trait: 'pierce', iconCategory: 'spear' },
        gun: { baseForm: 'bullet', trait: 'doubleCast', iconCategory: 'spear' },
        sword: { baseForm: 'sword', trait: 'berserk', iconCategory: 'sword' },
        magic: { baseForm: 'orbit', trait: 'orbitBlade', iconCategory: 'staff' },
        shotgun: { baseForm: 'spread', trait: 'knockback', iconCategory: 'axe' },
        smg: { baseForm: 'bullet', trait: 'rapidFire', iconCategory: 'spear' },
        sniper: { baseForm: 'laser', trait: 'execute', iconCategory: 'spear' },
        boomerang: { baseForm: 'boomerang', trait: 'bounce', iconCategory: 'axe' },
        flamethrower: { baseForm: 'flame', trait: 'burn', iconCategory: 'staff' },
        lightning: { baseForm: 'lightning', trait: 'chainLightning', iconCategory: 'staff' },
        bomb: { baseForm: 'bomb', trait: 'explodeOnHit', iconCategory: 'hammer' },
        axe: { baseForm: 'boomerang', trait: 'giant', iconCategory: 'axe' },
        spear: { baseForm: 'laser', trait: 'pierce', iconCategory: 'spear' },
        hammer: { baseForm: 'bomb', trait: 'knockback', iconCategory: 'hammer' },
        dagger: { baseForm: 'spread', trait: 'poison', iconCategory: 'sword' },
        laser_gun: { baseForm: 'laser', trait: 'overdrive', iconCategory: 'staff' }
    };

    static FORM_TO_ICON_CATEGORY = {
        sword: 'sword',
        boomerang: 'axe',
        bomb: 'hammer',
        lightning: 'staff',
        flame: 'staff',
        orbit: 'staff',
        laser: 'spear',
        spread: 'axe',
        bullet: 'spear'
    };

    static PREFIXES = ['폭주하는', '수상한', '광속의', '전설의', '혼돈의', '초월한', '마도공학', '고대의'];
    static SUFFIXES = ['대합체', '오버드라이브', '개조형', '프로토타입', 'MK-II', '극한형'];

    static normalizeIngredients(ingredients = []) {
        const list = Array.isArray(ingredients) ? ingredients : [ingredients];
        return list
            .map(entry => {
                if (typeof entry === 'string') return { key: entry, rarity: 'common' };
                if (entry && typeof entry === 'object' && entry.key) {
                    return { key: entry.key, rarity: entry.rarity || 'common' };
                }
                return null;
            })
            .filter(Boolean);
    }

    static detectHiddenRecipe(ingredientKeys = []) {
        for (let i = 0; i < ingredientKeys.length; i++) {
            for (let j = i + 1; j < ingredientKeys.length; j++) {
                const key = `${ingredientKeys[i]}+${ingredientKeys[j]}`;
                if (weaponCombinations[key]) {
                    return weaponCombinations[key];
                }
            }
        }
        return null;
    }

    static formatTraitLabels(traitStacks = {}) {
        return Object.entries(traitStacks).map(([id, stack]) => {
            const base = TRAIT_MAP.get(id)?.label || id;
            return stack >= 2 ? `${base}★${stack}` : base;
        });
    }

    /**
     * 투입 재료의 최고 등급·개수·히든/오버클럭 여부를 종합해 초기 4등급 결정
     */
    static rollInitialRarity(normIngredients = [], isOverclock = false, hiddenRecipe = null) {
        let maxRank = 0;
        let rarityScore = 0;
        for (const item of normIngredients) {
            const r = getRarityRank(item.rarity);
            if (r > maxRank) maxRank = r;
            rarityScore += r + 0.45;
        }
        if (hiddenRecipe) rarityScore += 1.6;
        if (isOverclock) rarityScore += 1.0;

        let rank = maxRank;
        // 재료 개수/등급이 높으면 상위 등급으로 승급 롤링
        if (rank < 3 && Math.random() < Math.min(0.85, 0.16 + rarityScore * 0.14)) {
            rank++;
        }
        if (rank < 3 && (isOverclock || hiddenRecipe) && Math.random() < 0.35) {
            rank++;
        }
        return RARITY_ORDER[Math.min(3, rank)];
    }

    static buildFunnyName(ingredientKeys = [], traitLabels = [], hiddenRecipe = null, rarityLabel = '') {
        if (hiddenRecipe && weaponStats[hiddenRecipe]?.label) {
            const prefix = traitLabels.length > 0 ? `[${traitLabels.slice(0, 2).join('·')}] ` : '';
            return `${prefix}★히든 ${weaponStats[hiddenRecipe].label}★`;
        }
        const names = ingredientKeys.map(k => weaponStats[k]?.label || k);
        const unique = [...new Set(names)];
        const a = unique[0] || '미확인';
        const b = unique[1] || a;
        const rest = unique.slice(2);

        const templates = [
            () => (rest.length > 0 ? `${a}에 ${b}이랑 ${rest.join(', ')} 꽂음` : `${a} 달린 ${b}`),
            () => `${b} 감싼 ${a}`,
            () => `폭주하는 ${a} (${b} 맛)`,
            () => `${unique.join(' + ')} 대합체`,
            () => `${rarityLabel || '수상한'} ${a}형 ${b}`
        ];
        const baseName = pickRandom(templates)();
        const prefix = traitLabels.length > 0 ? `[${traitLabels.slice(0, 2).join('·')}] ` : '';
        return `${prefix}${baseName}`;
    }

    static pickIconFrame(baseForm) {
        const category = this.FORM_TO_ICON_CATEGORY[baseForm] || 'sword';
        const pool = WEAPON_FRAMES[category]?.length ? WEAPON_FRAMES[category] : ALL_WEAPON_FRAMES;
        return pickRandom(pool) ?? 0;
    }

    /**
     * 호환성/배타 규칙 및 등급 슬롯 상한을 엄격히 지키며 특성 1개 추가/강화
     */
    static _tryAddCompatibleTrait(traitStacks, baseForm, maxSlots, preferredTraitId = null) {
        const currentIds = Object.keys(traitStacks);

        // 1) 선호 특성이 이미 보유 중이면 스택 강화 (최대 3)
        if (preferredTraitId && traitStacks[preferredTraitId]) {
            if (traitStacks[preferredTraitId] < 3) {
                traitStacks[preferredTraitId]++;
                return { action: 'upgrade', traitId: preferredTraitId };
            }
        }

        // 2) 빈 슬롯이 있을 때만 신규 특성 추가 (호환 + 배타 규칙 준수)
        if (currentIds.length < maxSlots) {
            const eligible = getEligibleTraits(baseForm, currentIds);
            if (eligible.length > 0) {
                const picked = (preferredTraitId && eligible.find(t => t.id === preferredTraitId))
                    || pickWeightedTrait(eligible);
                if (picked) {
                    traitStacks[picked.id] = 1;
                    return { action: 'add', traitId: picked.id };
                }
            }
        }

        // 3) 슬롯이 꽉 찬 경우: 기존 특성 중 3스택 미만인 것을 초월 강화
        const upgradable = currentIds.filter(id => traitStacks[id] < 3);
        if (upgradable.length > 0 && Math.random() < 0.72) {
            const upId = pickRandom(upgradable);
            traitStacks[upId]++;
            return { action: 'upgrade', traitId: upId };
        }

        // 4) 또는 낮은 스택 특성 1개를 새 호환 특성으로 교체(재련)
        if (currentIds.length > 0) {
            const sorted = [...currentIds].sort((a, b) => traitStacks[a] - traitStacks[b]);
            const dropId = sorted[0];
            const remaining = currentIds.filter(id => id !== dropId);
            const eligible = getEligibleTraits(baseForm, remaining).filter(t => t.id !== dropId);
            const replacement = pickWeightedTrait(eligible);
            if (replacement) {
                delete traitStacks[dropId];
                traitStacks[replacement.id] = 1;
                return { action: 'reforge', droppedId: dropId, traitId: replacement.id };
            }
        }

        return { action: 'none' };
    }

    static generate(ingredients = ['gun', 'sword'], options = {}) {
        const norm = this.normalizeIngredients(ingredients);
        const keys = norm.length > 0 ? norm.map(i => i.key) : ['gun', 'sword'];
        const count = keys.length;

        const hiddenRecipe = this.detectHiddenRecipe(keys);
        const isOverclock = Boolean(hiddenRecipe) || Math.random() < 0.2;
        const rarity = options.forcedRarity || this.rollInitialRarity(norm, isOverclock, hiddenRecipe);
        const rarityInfo = getRarityInfo(rarity);
        const maxTraitSlots = rarityInfo.maxTraitSlots;

        const dnaList = keys.map(k => this.WEAPON_DNA[k]).filter(Boolean);
        const baseForm = dnaList.length > 0
            ? pickRandom(dnaList).baseForm
            : pickRandom(this.BASE_FORMS);

        const traitStacks = {};
        // 재료 DNA 특성 우선 반영 (슬롯 상한 및 배타 규칙 준수)
        const shuffledDna = [...dnaList].sort(() => Math.random() - 0.5);
        for (const dna of shuffledDna) {
            if (Object.keys(traitStacks).length >= maxTraitSlots) break;
            if (dna.trait) {
                this._tryAddCompatibleTrait(traitStacks, baseForm, maxTraitSlots, dna.trait);
            }
        }
        // 남은 슬롯을 26종 호환 특성 풀에서 채움
        let guard = 0;
        while (Object.keys(traitStacks).length < maxTraitSlots && guard < 12) {
            guard++;
            this._tryAddCompatibleTrait(traitStacks, baseForm, maxTraitSlots, null);
        }
        // 오버클럭이면 보유 특성 1개 추가 초월(★2)
        if (isOverclock) {
            const owned = Object.keys(traitStacks);
            if (owned.length > 0) {
                const boostId = pickRandom(owned);
                traitStacks[boostId] = Math.min(3, traitStacks[boostId] + 1);
            }
        }

        const traits = Object.keys(traitStacks);
        const traitLabels = this.formatTraitLabels(traitStacks);

        const bonusDamage = Math.max(0, count - 2) * 5;
        let damage = (randInt(18, 30) + bonusDamage) * rarityInfo.damageMult;
        let cooldown = randInt(190, 400);

        if (traitStacks.rapidFire) {
            cooldown = Math.max(95, Math.round(cooldown * Math.pow(0.8, traitStacks.rapidFire)));
        }
        if (isOverclock) {
            damage += 12;
            cooldown = Math.max(95, Math.round(cooldown * 0.92));
        }

        return {
            uid: createUid(),
            isProcedural: true,
            baseId: keys[0] || 'gun',
            label: this.buildFunnyName(keys, traitLabels, hiddenRecipe, rarityInfo.label),
            rarity,
            rarityLabel: rarityInfo.label,
            rarityColor: rarityInfo.color,
            rarityHex: rarityInfo.hex,
            tier: rarityInfo.label,
            tierColor: rarityInfo.color,
            baseForm,
            frame: this.pickIconFrame(baseForm),
            maxTraitSlots,
            traits,
            traitStacks,
            traitLabels,
            damage: Math.round(damage),
            cooldown,
            attachCount: 0,
            isOverclock,
            hiddenRecipe,
            tint: isOverclock ? rarityInfo.hex : randomBrightHex(140, 255)
        };
    }

    /**
     * 기존 무기에 재료를 추가 합체:
     * - 재료 등급/개수에 따라 4등급 승급 판정 (승급 시 특성 슬롯 확장!)
     * - 슬롯 상한을 지키며 신규 특성 추가 / 기존 특성 초월(★2~★3) / 재련 교체 수행
     */
    static attach(currentWeapon, ingredients = []) {
        const norm = this.normalizeIngredients(ingredients);
        if (!currentWeapon || norm.length === 0) return currentWeapon;

        const keys = norm.map(i => i.key);
        const hiddenRecipe = this.detectHiddenRecipe(keys);
        const isOverclock = Boolean(hiddenRecipe) || Math.random() < 0.22;

        // 현재 등급 & 승급 판정
        const prevRarity = currentWeapon.rarity || 'common';
        const prevRank = getRarityRank(prevRarity);
        const highestMatRank = norm.reduce((m, it) => Math.max(m, getRarityRank(it.rarity)), 0);
        const promoteChance = Math.min(0.85, 0.22 + norm.length * 0.12 + highestMatRank * 0.18 + (isOverclock ? 0.25 : 0));

        let nextRarity = prevRarity;
        let promoted = false;
        if (highestMatRank > prevRank) {
            nextRarity = RARITY_ORDER[highestMatRank];
            promoted = true;
        } else if (prevRank < 3 && Math.random() < promoteChance) {
            nextRarity = promoteRarity(prevRarity, 1);
            promoted = true;
        }

        const rarityInfo = getRarityInfo(nextRarity);
        const maxTraitSlots = rarityInfo.maxTraitSlots;

        const dnaList = keys.map(k => this.WEAPON_DNA[k]).filter(Boolean);
        let nextBaseForm = currentWeapon.baseForm || 'bullet';
        let nextFrame = currentWeapon.frame;
        let nextTint = currentWeapon.tint;
        // 30% 확률로 기본 공격 형태 변이 (단, 기존 특성과 크게 충돌하지 않도록 유지)
        if (Math.random() < 0.3) {
            nextBaseForm = dnaList.length > 0 ? pickRandom(dnaList).baseForm : pickRandom(this.BASE_FORMS);
            nextFrame = this.pickIconFrame(nextBaseForm);
            nextTint = isOverclock ? rarityInfo.hex : randomBrightHex(140, 255);
        }

        const traitStacks = { ...(currentWeapon.traitStacks || {}) };
        if (Object.keys(traitStacks).length === 0 && Array.isArray(currentWeapon.traits)) {
            currentWeapon.traits.forEach(t => { traitStacks[t] = 1; });
        }

        // 이전 형태에서 넘어온 초과 슬롯이 있으면 상한으로 정돈
        while (Object.keys(traitStacks).length > maxTraitSlots) {
            const firstKey = Object.keys(traitStacks)[0];
            delete traitStacks[firstKey];
        }

        const rollCount = Math.min(2, norm.length) + (isOverclock ? 1 : 0);
        let lastAction = 'none';
        for (let i = 0; i < rollCount; i++) {
            const pref = dnaList[i]?.trait || null;
            const res = this._tryAddCompatibleTrait(traitStacks, nextBaseForm, maxTraitSlots, pref);
            if (res.action !== 'none') lastAction = res.action;
        }

        const nextTraits = Object.keys(traitStacks);
        const nextTraitLabels = this.formatTraitLabels(traitStacks);
        const attachCount = (currentWeapon.attachCount || 0) + norm.length;

        const perItemGain = Math.max(3, 6.5 - (currentWeapon.attachCount || 0) * 0.3);
        const rarityJumpMult = promoted ? 1.18 : 1.0;
        let nextDamage = ((currentWeapon.damage || 22) + norm.length * perItemGain) * rarityJumpMult;
        let nextCooldown = Math.max(95, Math.round((currentWeapon.cooldown || 300) * Math.pow(0.96, norm.length)));

        if (isOverclock) {
            nextDamage = nextDamage * 1.12 + 12;
            nextCooldown = Math.max(95, Math.round(nextCooldown * 0.92));
        }

        const prefix = pickRandom(this.PREFIXES);
        const suffix = pickRandom(this.SUFFIXES);
        const firstMat = weaponStats[keys[0]]?.label || keys[0];
        const tag = nextTraitLabels.slice(0, 2).join('·');
        const nextLabel = hiddenRecipe && weaponStats[hiddenRecipe]?.label
            ? `[${tag}] ★히든 ${weaponStats[hiddenRecipe].label} (+${attachCount})★`
            : `[${tag}] ${prefix} ${firstMat} ${suffix} (+${attachCount})`;

        return {
            ...currentWeapon,
            uid: currentWeapon.uid || createUid(),
            isProcedural: true,
            label: nextLabel,
            rarity: nextRarity,
            rarityLabel: rarityInfo.label,
            rarityColor: rarityInfo.color,
            rarityHex: rarityInfo.hex,
            tier: rarityInfo.label,
            tierColor: rarityInfo.color,
            maxTraitSlots,
            baseForm: nextBaseForm,
            frame: nextFrame,
            tint: nextTint,
            traits: nextTraits,
            traitStacks,
            traitLabels: nextTraitLabels,
            damage: Math.round(nextDamage),
            cooldown: nextCooldown,
            attachCount,
            isOverclock,
            promoted,
            lastAction,
            hiddenRecipe
        };
    }

    /**
     * 도박 카드(연금술 도박 등) 성공 시 기존 무기를 즉시 오버클럭 강화 & 등급 승급 시도
     */
    static overclockWeapon(currentWeapon) {
        if (!currentWeapon) return null;
        const prevRarity = currentWeapon.rarity || 'common';
        const nextRarity = promoteRarity(prevRarity, 1);
        const rarityInfo = getRarityInfo(nextRarity);
        const maxTraitSlots = rarityInfo.maxTraitSlots;

        const traitStacks = { ...(currentWeapon.traitStacks || {}) };
        this._tryAddCompatibleTrait(traitStacks, currentWeapon.baseForm || 'bullet', maxTraitSlots, null);

        const nextTraits = Object.keys(traitStacks);
        const nextTraitLabels = this.formatTraitLabels(traitStacks);
        const attachCount = (currentWeapon.attachCount || 0) + 1;
        const nextDamage = Math.round((currentWeapon.damage || 22) * 1.2 + 10);
        const nextCooldown = Math.max(95, Math.round((currentWeapon.cooldown || 260) * 0.92));

        return {
            ...currentWeapon,
            uid: currentWeapon.uid || createUid(),
            isProcedural: true,
            rarity: nextRarity,
            rarityLabel: rarityInfo.label,
            rarityColor: rarityInfo.color,
            rarityHex: rarityInfo.hex,
            tier: rarityInfo.label,
            tierColor: rarityInfo.color,
            maxTraitSlots,
            traits: nextTraits,
            traitStacks,
            traitLabels: nextTraitLabels,
            damage: nextDamage,
            cooldown: nextCooldown,
            attachCount,
            isOverclock: true
        };
    }
}
