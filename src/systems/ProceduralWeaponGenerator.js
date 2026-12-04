import Phaser from 'phaser';
import { weaponStats, weaponCombinations } from '../config/gameConfig.js';
import { WEAPON_FRAMES, ALL_WEAPON_FRAMES } from '../config/weaponFrames.js';

/**
 * 2개 이상의 무기를 조합해 재료의 정체성(이름, 효과, 도트 아이콘)이 일치하는
 * 예측 불가능한 랜덤 무기(등급/대성공/초월 특성 스택 지원)를 생성하는 절차적 생성기
 */
export default class ProceduralWeaponGenerator {
    static BASE_FORMS = ['spread', 'bullet', 'boomerang', 'flame', 'bomb', 'sword', 'lightning', 'orbit', 'laser'];

    static TRAITS = [
        { id: 'homing', label: '유도' },
        { id: 'pierce', label: '관통' },
        { id: 'explodeOnHit', label: '폭발' },
        { id: 'chainLightning', label: '감전' },
        { id: 'chaosSpread', label: '난사' },
        { id: 'giant', label: '거대화' },
        { id: 'splitOnHit', label: '분열' },
        { id: 'bounce', label: '도탄' },
        { id: 'rapidFire', label: '속사' },
        { id: 'chill', label: '빙결' }
    ];

    static WEAPON_DNA = {
        shuriken: { baseForm: 'boomerang', trait: 'rapidFire', iconCategory: 'axe' },
        bow: { baseForm: 'bullet', trait: 'homing', iconCategory: 'spear' },
        crossbow: { baseForm: 'laser', trait: 'pierce', iconCategory: 'spear' },
        gun: { baseForm: 'bullet', trait: 'rapidFire', iconCategory: 'spear' },
        sword: { baseForm: 'sword', trait: 'pierce', iconCategory: 'sword' },
        magic: { baseForm: 'orbit', trait: 'homing', iconCategory: 'staff' },
        shotgun: { baseForm: 'spread', trait: 'chaosSpread', iconCategory: 'axe' },
        smg: { baseForm: 'bullet', trait: 'rapidFire', iconCategory: 'spear' },
        sniper: { baseForm: 'laser', trait: 'pierce', iconCategory: 'spear' },
        boomerang: { baseForm: 'boomerang', trait: 'bounce', iconCategory: 'axe' },
        flamethrower: { baseForm: 'flame', trait: 'chaosSpread', iconCategory: 'staff' },
        lightning: { baseForm: 'lightning', trait: 'chainLightning', iconCategory: 'staff' },
        bomb: { baseForm: 'bomb', trait: 'explodeOnHit', iconCategory: 'hammer' },
        axe: { baseForm: 'boomerang', trait: 'giant', iconCategory: 'axe' },
        spear: { baseForm: 'laser', trait: 'pierce', iconCategory: 'spear' },
        hammer: { baseForm: 'bomb', trait: 'explodeOnHit', iconCategory: 'hammer' },
        dagger: { baseForm: 'spread', trait: 'rapidFire', iconCategory: 'sword' },
        laser_gun: { baseForm: 'laser', trait: 'splitOnHit', iconCategory: 'staff' }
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

    static TIER_STYLES = {
        C: { color: '#cccccc', hex: 0xcccccc },
        B: { color: '#44ccff', hex: 0x44ccff },
        A: { color: '#cc66ff', hex: 0xcc66ff },
        S: { color: '#ffaa00', hex: 0xffaa00 },
        SS: { color: '#ff4488', hex: 0xff4488 },
        SSR: { color: '#ffd700', hex: 0xffd700 }
    };

    static PREFIXES = ['폭주하는', '수상한', '광속의', '전설의', '혼돈의', '초월한', '마도공학', '기괴한'];
    static SUFFIXES = ['대합체', '오버드라이브', '개조형', '프로토타입', 'MK-II', '극한형'];

    static detectHiddenRecipe(ingredients = []) {
        for (let i = 0; i < ingredients.length; i++) {
            for (let j = i + 1; j < ingredients.length; j++) {
                const key = `${ingredients[i]}+${ingredients[j]}`;
                if (weaponCombinations[key]) {
                    return weaponCombinations[key];
                }
            }
        }
        return null;
    }

    static formatTraitLabels(traitStacks = {}) {
        const traitMap = new Map(this.TRAITS.map(t => [t.id, t.label]));
        return Object.entries(traitStacks).map(([id, stack]) => {
            const base = traitMap.get(id) || id;
            return stack >= 2 ? `${base}★${stack}` : base;
        });
    }

    static computeTier(traitStacks = {}, attachCount = 0, isOverclock = false, hiddenRecipe = null) {
        const totalStacks = Object.values(traitStacks).reduce((sum, v) => sum + v, 0);
        const evolvedCount = Object.values(traitStacks).filter(v => v >= 2).length;
        const score = totalStacks + evolvedCount * 2 + attachCount + (isOverclock ? 3 : 0) + (hiddenRecipe ? 3 : 0);

        if (score >= 13) return 'SSR';
        if (score >= 10) return 'SS';
        if (score >= 7) return 'S';
        if (score >= 5) return 'A';
        if (score >= 3) return 'B';
        return 'C';
    }

    static buildFunnyName(ingredients = [], traitLabels = [], hiddenRecipe = null) {
        if (hiddenRecipe && weaponStats[hiddenRecipe]?.label) {
            const prefix = traitLabels.length > 0 ? `[${traitLabels.slice(0, 2).join('·')}] ` : '';
            return `${prefix}★히든 ${weaponStats[hiddenRecipe].label}★`;
        }
        const names = ingredients.map(k => weaponStats[k]?.label || k);
        const unique = [...new Set(names)];
        const a = unique[0] || '미확인';
        const b = unique[1] || a;
        const rest = unique.slice(2);

        const templates = [
            () => (rest.length > 0 ? `${a}에 ${b}이랑 ${rest.join(', ')} 꽂음` : `${a} 달린 ${b}`),
            () => `${b} 감싼 ${a}`,
            () => `폭주하는 ${a} (${b} 맛)`,
            () => `${unique.join(' + ')} 대합체`,
            () => `수상한 ${a}형 ${b}`
        ];
        const baseName = Phaser.Utils.Array.GetRandom(templates)();
        const prefix = traitLabels.length > 0 ? `[${traitLabels.slice(0, 2).join('·')}] ` : '';
        return `${prefix}${baseName}`;
    }

    static pickIconFrame(baseForm) {
        const category = this.FORM_TO_ICON_CATEGORY[baseForm] || 'sword';
        const pool = WEAPON_FRAMES[category]?.length ? WEAPON_FRAMES[category] : ALL_WEAPON_FRAMES;
        return Phaser.Utils.Array.GetRandom(pool) ?? 0;
    }

    static generate(ingredients = ['gun', 'sword']) {
        const list = Array.isArray(ingredients) ? ingredients : ['gun', 'sword'];
        const count = list.length;

        const hiddenRecipe = this.detectHiddenRecipe(list);
        const isOverclock = Boolean(hiddenRecipe) || Math.random() < 0.2;

        const dnaList = list.map(k => this.WEAPON_DNA[k]).filter(Boolean);
        const baseForm = dnaList.length > 0
            ? Phaser.Utils.Array.GetRandom(dnaList).baseForm
            : Phaser.Utils.Array.GetRandom(this.BASE_FORMS);

        const traitStacks = {};
        const addTrait = (id) => {
            traitStacks[id] = Math.min(3, (traitStacks[id] || 0) + 1);
        };

        for (const dna of dnaList) {
            if (dna.trait) addTrait(dna.trait);
        }

        const extraRolls = Math.max(1, count - 1) + (isOverclock ? 1 : 0);
        for (let i = 0; i < extraRolls; i++) {
            addTrait(Phaser.Utils.Array.GetRandom(this.TRAITS).id);
        }

        const traits = Object.keys(traitStacks);
        const traitLabels = this.formatTraitLabels(traitStacks);

        const bonusDamage = Math.max(0, count - 2) * 6;
        let damage = Phaser.Math.Between(18, 34) + bonusDamage;
        let cooldown = Phaser.Math.Between(180, 420);

        if (traitStacks.rapidFire) {
            cooldown = Math.max(100, Math.round(cooldown * Math.pow(0.78, traitStacks.rapidFire)));
        }
        if (isOverclock) {
            damage += 14;
            cooldown = Math.max(95, Math.round(cooldown * 0.9));
        }

        const tier = this.computeTier(traitStacks, 0, isOverclock, hiddenRecipe);
        const tierStyle = this.TIER_STYLES[tier] || this.TIER_STYLES.C;

        return {
            isProcedural: true,
            label: this.buildFunnyName(list, traitLabels, hiddenRecipe),
            baseForm,
            frame: this.pickIconFrame(baseForm),
            traits,
            traitStacks,
            traitLabels,
            damage: Math.round(damage),
            cooldown,
            attachCount: 0,
            tier,
            tierColor: tierStyle.color,
            isOverclock,
            hiddenRecipe,
            tint: isOverclock ? 0xffdd55 : Phaser.Display.Color.RandomRGB(140, 255).color
        };
    }

    /**
     * 기존 무기에 주운 무기들을 덕지덕지 붙여 특성 스택(초월 진화), 등급, 대성공을 누적합니다.
     */
    static attach(currentWeapon, ingredients = []) {
        const list = Array.isArray(ingredients) ? ingredients : [ingredients];
        if (!currentWeapon || list.length === 0) return currentWeapon;

        const hiddenRecipe = this.detectHiddenRecipe(list);
        const isOverclock = Boolean(hiddenRecipe) || Math.random() < 0.2;

        const traitStacks = { ...(currentWeapon.traitStacks || {}) };
        if (Object.keys(traitStacks).length === 0 && Array.isArray(currentWeapon.traits)) {
            currentWeapon.traits.forEach(t => { traitStacks[t] = 1; });
        }

        const addTrait = (id) => {
            traitStacks[id] = Math.min(3, (traitStacks[id] || 0) + 1);
        };

        const dnaList = list.map(k => this.WEAPON_DNA[k]).filter(Boolean);
        for (const dna of dnaList) {
            if (dna.trait) addTrait(dna.trait);
        }

        // 랜덤 보너스 특성 (중첩 허용 -> 초월 진화 유도)
        const bonusCount = isOverclock ? 2 : 1;
        for (let i = 0; i < bonusCount; i++) {
            addTrait(Phaser.Utils.Array.GetRandom(this.TRAITS).id);
        }

        const nextTraits = Object.keys(traitStacks);
        const nextTraitLabels = this.formatTraitLabels(traitStacks);
        const attachCount = (currentWeapon.attachCount || 0) + list.length;

        // 완만한 선형 성장 + 오버클럭 가산 보너스로 초반 데미지 폭주 방지
        const perItemGain = Math.max(3, 7 - (currentWeapon.attachCount || 0) * 0.35);
        let nextDamage = (currentWeapon.damage || 22) + list.length * perItemGain;
        let nextCooldown = Math.max(95, Math.round((currentWeapon.cooldown || 300) * Math.pow(0.96, list.length)));

        if (isOverclock) {
            nextDamage = nextDamage * 1.12 + 14;
            nextCooldown = Math.max(95, Math.round(nextCooldown * 0.92));
        }

        const prefix = Phaser.Utils.Array.GetRandom(this.PREFIXES);
        const suffix = Phaser.Utils.Array.GetRandom(this.SUFFIXES);
        const firstMat = weaponStats[list[0]]?.label || list[0];
        const tag = nextTraitLabels.slice(0, 2).join('·');
        const nextLabel = hiddenRecipe && weaponStats[hiddenRecipe]?.label
            ? `[${tag}] ★히든 ${weaponStats[hiddenRecipe].label} (+${attachCount})★`
            : `[${tag}] ${prefix} ${firstMat} ${suffix} (+${attachCount})`;

        // 40% 확률로 기본 공격 형태(baseForm) 및 외형(frame) 변이
        let nextBaseForm = currentWeapon.baseForm;
        let nextFrame = currentWeapon.frame;
        let nextTint = currentWeapon.tint;
        if (Math.random() < 0.4) {
            nextBaseForm = dnaList.length > 0
                ? Phaser.Utils.Array.GetRandom(dnaList).baseForm
                : Phaser.Utils.Array.GetRandom(this.BASE_FORMS);
            nextFrame = this.pickIconFrame(nextBaseForm);
            nextTint = isOverclock ? 0xffdd55 : Phaser.Display.Color.RandomRGB(140, 255).color;
        }

        const tier = this.computeTier(traitStacks, attachCount, isOverclock, hiddenRecipe);
        const tierStyle = this.TIER_STYLES[tier] || this.TIER_STYLES.C;

        return {
            ...currentWeapon,
            isProcedural: true,
            label: nextLabel,
            baseForm: nextBaseForm,
            frame: nextFrame,
            tint: nextTint,
            traits: nextTraits,
            traitStacks,
            traitLabels: nextTraitLabels,
            damage: Math.round(nextDamage),
            cooldown: nextCooldown,
            attachCount,
            tier,
            tierColor: tierStyle.color,
            isOverclock,
            hiddenRecipe
        };
    }

    /**
     * 도박 카드(연금술 도박 등) 성공 시 기존 무기를 즉시 오버클럭 강화
     */
    static overclockWeapon(currentWeapon) {
        if (!currentWeapon) return null;
        const traitStacks = { ...(currentWeapon.traitStacks || {}) };
        const randomTrait = Phaser.Utils.Array.GetRandom(this.TRAITS).id;
        traitStacks[randomTrait] = Math.min(3, (traitStacks[randomTrait] || 0) + 1);

        const nextTraits = Object.keys(traitStacks);
        const nextTraitLabels = this.formatTraitLabels(traitStacks);
        const attachCount = (currentWeapon.attachCount || 0) + 1;
        const nextDamage = Math.round((currentWeapon.damage || 22) * 1.2 + 10);
        const nextCooldown = Math.max(95, Math.round((currentWeapon.cooldown || 260) * 0.92));
        const tier = this.computeTier(traitStacks, attachCount, true, null);
        const tierStyle = this.TIER_STYLES[tier] || this.TIER_STYLES.S;

        return {
            ...currentWeapon,
            isProcedural: true,
            traits: nextTraits,
            traitStacks,
            traitLabels: nextTraitLabels,
            damage: nextDamage,
            cooldown: nextCooldown,
            attachCount,
            tier,
            tierColor: tierStyle.color,
            isOverclock: true
        };
    }
}
