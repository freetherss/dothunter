/**
 * localStorage 기반 영구 메타 저장 매니저 (창고 무기, 장착 무기, 골드, 최고 기록)
 * Milestone 2의 단일 WeaponInstance JSON 스키마를 변환 없이 그대로 저장/복원합니다.
 */
const STORAGE_KEY = 'dothunter_save_v1';
const MAX_VAULT_SIZE = 36;

const DISMANTLE_GOLD = {
    common: 15,
    rare: 35,
    treasure: 80,
    legendary: 180
};

function getDefaultState() {
    return {
        version: 1,
        gold: 100, // 신규 유저 로비 가챠 1회 체험 지원
        vault: [],
        equippedUid: null,
        bestChapter: 1,
        bestScore: 0,
        totalClears: 0
    };
}

function getStorage() {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage;
        }
    } catch {
        // ignore storage restrictions
    }
    return null;
}

class SaveManager {
    constructor() {
        this.state = this.load();
    }

    load() {
        const storage = getStorage();
        if (!storage) return getDefaultState();
        try {
            const raw = storage.getItem(STORAGE_KEY);
            if (!raw) return getDefaultState();
            const parsed = JSON.parse(raw);
            return {
                ...getDefaultState(),
                ...parsed,
                vault: Array.isArray(parsed.vault) ? parsed.vault : []
            };
        } catch {
            return getDefaultState();
        }
    }

    save() {
        const storage = getStorage();
        if (!storage) return;
        try {
            storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        } catch {
            // ignore quota errors
        }
    }

    getState() {
        return this.state;
    }

    addGold(amount) {
        this.state.gold = Math.max(0, (this.state.gold || 0) + Math.round(amount));
        this.save();
        return this.state.gold;
    }

    spendGold(amount) {
        if ((this.state.gold || 0) < amount) return false;
        this.state.gold -= amount;
        this.save();
        return true;
    }

    addWeaponToVault(weapon) {
        if (!weapon || !weapon.isProcedural) return { added: false, reason: 'invalid' };
        if (this.state.vault.length >= MAX_VAULT_SIZE) {
            return { added: false, reason: 'full' };
        }
        const clone = JSON.parse(JSON.stringify(weapon));
        if (!clone.uid || this.state.vault.some(w => w.uid === clone.uid)) {
            clone.uid = `wpn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        }
        this.state.vault.unshift(clone);
        this.save();
        return { added: true, weapon: clone };
    }

    equipWeapon(uid) {
        if (!uid) {
            this.state.equippedUid = null;
            this.save();
            return null;
        }
        const found = this.state.vault.find(w => w.uid === uid);
        this.state.equippedUid = found ? found.uid : null;
        this.save();
        return found || null;
    }

    getEquippedWeapon() {
        if (!this.state.equippedUid) return null;
        const found = this.state.vault.find(w => w.uid === this.state.equippedUid);
        return found ? JSON.parse(JSON.stringify(found)) : null;
    }

    dismantleWeapon(uid) {
        const idx = this.state.vault.findIndex(w => w.uid === uid);
        if (idx < 0) return { ok: false, goldGained: 0 };
        const [removed] = this.state.vault.splice(idx, 1);
        if (this.state.equippedUid === uid) {
            this.state.equippedUid = null;
        }
        const goldGained = DISMANTLE_GOLD[removed.rarity] || 15;
        this.state.gold = (this.state.gold || 0) + goldGained;
        this.save();
        return { ok: true, goldGained, weapon: removed };
    }

    /**
     * 런 종료/클리어 시 골드 정산, 최고 기록 갱신, 최종 조합 무기 자동 창고 보관
     */
    recordRunResult({ score = 0, chapter = 1, gold = 0, weapon = null, cleared = false } = {}) {
        const numericChapter = typeof chapter === 'number' ? chapter : 1;
        this.state.gold = (this.state.gold || 0) + Math.max(0, Math.round(gold));
        this.state.bestScore = Math.max(this.state.bestScore || 0, Math.round(score));
        this.state.bestChapter = Math.max(this.state.bestChapter || 1, numericChapter);
        if (cleared) {
            this.state.totalClears = (this.state.totalClears || 0) + 1;
        }
        let vaultResult = { added: false, reason: 'none' };
        if (weapon && weapon.isProcedural) {
            vaultResult = this.addWeaponToVault(weapon);
        } else {
            this.save();
        }
        return {
            goldTotal: this.state.gold,
            vaultResult
        };
    }

    static get MAX_VAULT_SIZE() {
        return MAX_VAULT_SIZE;
    }

    static get DISMANTLE_GOLD() {
        return DISMANTLE_GOLD;
    }
}

export const saveManager = new SaveManager();
export { SaveManager, MAX_VAULT_SIZE, DISMANTLE_GOLD };
