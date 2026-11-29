import Phaser from 'phaser';
import { weaponStats } from '../config/gameConfig.js';

/**
 * 2개 이상의 무기를 조합해 예측 불가능한 랜덤 무기와 재치 있는 한국어 이름을 생성하는 절차적 생성기
 */
export default class ProceduralWeaponGenerator {
    static BASE_FORMS = ['spread', 'bullet', 'boomerang', 'flame', 'bomb', 'sword', 'lightning'];

    static TRAITS = [
        { id: 'homing', label: '유도' },
        { id: 'pierce', label: '관통' },
        { id: 'explodeOnHit', label: '폭발' },
        { id: 'chainLightning', label: '감전' },
        { id: 'chaosSpread', label: '난사' },
        { id: 'giant', label: '거대화' }
    ];

    static buildFunnyName(ingredients = []) {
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
        return Phaser.Utils.Array.GetRandom(templates)();
    }

    static generate(ingredients = ['gun', 'sword']) {
        const count = Array.isArray(ingredients) ? ingredients.length : ingredients;
        const list = Array.isArray(ingredients) ? ingredients : ['gun', 'sword'];

        const baseForm = Phaser.Utils.Array.GetRandom(this.BASE_FORMS);
        const traitCount = Math.min(this.TRAITS.length, Phaser.Math.Between(2, 1 + count));
        const pickedTraits = Phaser.Utils.Array.Shuffle([...this.TRAITS]).slice(0, traitCount);
        const bonusDamage = Math.max(0, count - 2) * 0.6;

        return {
            isProcedural: true,
            label: this.buildFunnyName(list),
            baseForm,
            traits: pickedTraits.map(t => t.id),
            traitLabels: pickedTraits.map(t => t.label),
            damage: Phaser.Math.FloatBetween(1.5, 4.0) + bonusDamage,
            cooldown: Phaser.Math.Between(140, 480),
            tint: Phaser.Display.Color.RandomRGB(100, 255).color
        };
    }
}
