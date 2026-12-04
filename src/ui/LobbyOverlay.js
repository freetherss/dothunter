import { saveManager, MAX_VAULT_SIZE, DISMANTLE_GOLD } from '../systems/SaveManager.js';
import ProceduralWeaponGenerator from '../systems/ProceduralWeaponGenerator.js';
import { itemMap } from '../config/gameConfig.js';
import { WEAPON_RARITIES, rollDropRarity } from '../config/weaponTraits.js';

const LOBBY_GACHA_COST = 100;

/**
 * 코딩 자원을 최소화하고 깔끔한 그리드/필터/스크롤 UX를 제공하는
 * 경량 HTML/CSS DOM 오버레이 로비 창고 & 가챠 UI 모듈
 */
class LobbyOverlay {
    constructor() {
        this.root = null;
        this.filter = 'all';
        this.bannerMsg = '';
        this.onClose = null;
        this._injectStyles();
    }

    _injectStyles() {
        if (typeof document === 'undefined' || document.getElementById('dh-lobby-style')) return;
        const style = document.createElement('style');
        style.id = 'dh-lobby-style';
        style.textContent = `
            #dh-lobby-overlay {
                position: fixed; inset: 0; z-index: 9999;
                background: rgba(5, 8, 18, 0.86);
                display: none; align-items: center; justify-content: center;
                font-family: 'Segoe UI', Arial, sans-serif; color: #f1f5f9;
            }
            #dh-lobby-overlay.open { display: flex; }
            .dh-modal {
                width: 760px; max-width: 95vw; height: 560px; max-height: 92vh;
                background: #0f172a; border: 2px solid #334155; border-radius: 12px;
                display: flex; flex-direction: column; overflow: hidden;
                box-shadow: 0 20px 60px rgba(0,0,0,0.75);
            }
            .dh-header {
                display: flex; justify-content: space-between; align-items: center;
                padding: 12px 16px; background: #1e293b; border-bottom: 1px solid #334155;
            }
            .dh-title { font-size: 18px; font-weight: 800; color: #fbbf24; }
            .dh-meta { font-size: 12px; color: #cbd5e1; display: flex; gap: 12px; align-items: center; }
            .dh-gold { color: #fbbf24; font-weight: 700; font-size: 14px; }
            .dh-toolbar {
                display: flex; justify-content: space-between; align-items: center;
                padding: 10px 16px; background: #111827; border-bottom: 1px solid #1f2937; gap: 8px; flex-wrap: wrap;
            }
            .dh-tabs { display: flex; gap: 6px; }
            .dh-tab {
                background: #1e293b; color: #cbd5e1; border: 1px solid #334155;
                border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer; font-weight: 600;
            }
            .dh-tab.active { background: #38bdf8; color: #0f172a; border-color: #38bdf8; }
            .dh-btn {
                border: none; border-radius: 6px; padding: 6px 12px; font-size: 12px;
                font-weight: 700; cursor: pointer; transition: transform 0.1s;
            }
            .dh-btn:hover { transform: translateY(-1px); }
            .dh-btn-gacha { background: linear-gradient(135deg, #f59e0b, #eab308); color: #111827; }
            .dh-btn-close { background: #334155; color: #f8fafc; }
            .dh-banner {
                padding: 7px 16px; font-size: 13px; font-weight: 700; text-align: center;
                background: #1e1b4b; color: #fde047; border-bottom: 1px solid #312e81;
            }
            .dh-grid {
                flex: 1; overflow-y: auto; padding: 14px 16px;
                display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; align-content: start;
            }
            .dh-card {
                background: #1e293b; border: 2px solid #475569; border-radius: 8px;
                padding: 10px; display: flex; flex-direction: column; gap: 6px;
            }
            .dh-card.equipped { box-shadow: 0 0 0 2px #22c55e, 0 0 14px rgba(34,197,94,0.35); }
            .dh-card-top { display: flex; justify-content: space-between; align-items: center; gap: 4px; }
            .dh-badge { font-size: 11px; font-weight: 800; padding: 2px 6px; border-radius: 4px; background: rgba(0,0,0,0.45); }
            .dh-name { font-size: 13px; font-weight: 700; line-height: 1.3; min-height: 32px; }
            .dh-stats { font-size: 11px; color: #94a3b8; }
            .dh-traits { display: flex; flex-wrap: wrap; gap: 4px; min-height: 22px; }
            .dh-chip { font-size: 10px; background: #0f172a; color: #38bdf8; border: 1px solid #334155; border-radius: 4px; padding: 1px 5px; }
            .dh-actions { display: flex; gap: 6px; margin-top: auto; padding-top: 4px; }
            .dh-actions .dh-btn { flex: 1; padding: 5px 6px; font-size: 11px; }
            .dh-btn-equip { background: #16a34a; color: #fff; }
            .dh-btn-unequip { background: #475569; color: #fff; }
            .dh-btn-dismantle { background: #7f1d1d; color: #fecaca; }
            .dh-empty {
                grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: #94a3b8; font-size: 14px; line-height: 1.7;
            }
        `;
        document.head.appendChild(style);
    }

    _ensureRoot() {
        if (this.root || typeof document === 'undefined') return;
        const el = document.createElement('div');
        el.id = 'dh-lobby-overlay';
        document.body.appendChild(el);
        this.root = el;
    }

    open(onClose = null) {
        this._ensureRoot();
        if (!this.root) return;
        this.onClose = onClose;
        this.bannerMsg = '';
        this.root.classList.add('open');
        this.render();
    }

    close() {
        if (this.root) this.root.classList.remove('open');
        if (typeof this.onClose === 'function') this.onClose();
    }

    _rollLobbyGacha() {
        const state = saveManager.getState();
        if (state.vault.length >= MAX_VAULT_SIZE) {
            this.bannerMsg = '창고가 가득 찼습니다! 불필요한 무기를 분해해 주세요.';
            this.render();
            return;
        }
        if (!saveManager.spendGold(LOBBY_GACHA_COST)) {
            this.bannerMsg = `골드가 부족합니다! (필요: ${LOBBY_GACHA_COST}G / 보유: ${state.gold}G)`;
            this.render();
            return;
        }
        const weaponKeys = Object.keys(itemMap).filter(k => itemMap[k].type === 'weapon');
        const pickA = weaponKeys[Math.floor(Math.random() * weaponKeys.length)];
        const pickB = weaponKeys[Math.floor(Math.random() * weaponKeys.length)];
        const rarity = rollDropRarity(3, { minRarity: 'rare', luckBonus: 0.35 });
        const weapon = ProceduralWeaponGenerator.generate(
            [{ key: pickA, rarity }, { key: pickB, rarity }],
            { forcedRarity: rarity }
        );
        saveManager.addWeaponToVault(weapon);
        this.filter = 'all';
        this.bannerMsg = `🎰 로비 가챠 획득! [${weapon.rarityLabel}] ${weapon.label} (창고 보관 완료)`;
        this.render();
    }

    render() {
        if (!this.root) return;
        const state = saveManager.getState();
        const filtered = this.filter === 'all'
            ? state.vault
            : state.vault.filter(w => w.rarity === this.filter);

        const tabs = [
            { id: 'all', label: `전체 (${state.vault.length})` },
            { id: 'common', label: '보통' },
            { id: 'rare', label: '희귀' },
            { id: 'treasure', label: '보물' },
            { id: 'legendary', label: '전설' }
        ];

        const cardsHtml = filtered.length === 0
            ? `<div class="dh-empty">보관된 무기가 없습니다.<br/>게임을 플레이해 조합 무기를 획득하거나, 우측 상단 <b>로비 무기 가챠(100G)</b>를 돌려보세요!</div>`
            : filtered.map(w => {
                const rInfo = WEAPON_RARITIES[w.rarity] || WEAPON_RARITIES.common;
                const isEq = state.equippedUid === w.uid;
                const dismantleVal = DISMANTLE_GOLD[w.rarity] || 15;
                const chips = (w.traitLabels || []).map(t => `<span class="dh-chip">${t}</span>`).join('');
                return `
                    <div class="dh-card ${isEq ? 'equipped' : ''}" style="border-color:${rInfo.color}">
                        <div class="dh-card-top">
                            <span class="dh-badge" style="color:${rInfo.color}">[${rInfo.label}]</span>
                            <span class="dh-stats">${(w.baseForm || 'bullet').toUpperCase()}</span>
                        </div>
                        <div class="dh-name" style="color:${rInfo.color}">${w.label}</div>
                        <div class="dh-stats">DMG ${w.damage} · ${w.cooldown}ms · 슬롯 ${(w.traits || []).length}/${w.maxTraitSlots || 4}</div>
                        <div class="dh-traits">${chips}</div>
                        <div class="dh-actions">
                            <button class="dh-btn ${isEq ? 'dh-btn-unequip' : 'dh-btn-equip'}" data-action="${isEq ? 'unequip' : 'equip'}" data-uid="${w.uid}">
                                ${isEq ? '장착 해제' : '출격 장착'}
                            </button>
                            <button class="dh-btn dh-btn-dismantle" data-action="dismantle" data-uid="${w.uid}">
                                분해 +${dismantleVal}G
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

        this.root.innerHTML = `
            <div class="dh-modal">
                <div class="dh-header">
                    <div class="dh-title">🏛 DOT HUNTER 창고 & 로비</div>
                    <div class="dh-meta">
                        <span class="dh-gold">💰 ${state.gold}G</span>
                        <span>창고 ${state.vault.length}/${MAX_VAULT_SIZE}</span>
                        <span>최고 Ch.${state.bestChapter}</span>
                        <span>클리어 ${state.totalClears}회</span>
                        <button class="dh-btn dh-btn-close" id="dh-close-btn">✕ 닫기</button>
                    </div>
                </div>
                <div class="dh-toolbar">
                    <div class="dh-tabs">
                        ${tabs.map(t => `<button class="dh-tab ${this.filter === t.id ? 'active' : ''}" data-filter="${t.id}">${t.label}</button>`).join('')}
                    </div>
                    <button class="dh-btn dh-btn-gacha" id="dh-gacha-btn">🎰 로비 무기 가챠 (${LOBBY_GACHA_COST}G · 희귀+ 확정)</button>
                </div>
                ${this.bannerMsg ? `<div class="dh-banner">${this.bannerMsg}</div>` : ''}
                <div class="dh-grid">${cardsHtml}</div>
            </div>
        `;

        this.root.querySelector('#dh-close-btn')?.addEventListener('click', () => this.close());
        this.root.querySelector('#dh-gacha-btn')?.addEventListener('click', () => this._rollLobbyGacha());
        this.root.querySelectorAll('[data-filter]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.filter = btn.getAttribute('data-filter');
                this.render();
            });
        });
        this.root.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.getAttribute('data-action');
                const uid = btn.getAttribute('data-uid');
                if (action === 'equip') {
                    saveManager.equipWeapon(uid);
                    this.bannerMsg = '✓ 출격 무기를 장착했습니다! 게임 시작 시 바로 들고 출격합니다.';
                } else if (action === 'unequip') {
                    saveManager.equipWeapon(null);
                    this.bannerMsg = '출격 무기 장착을 해제했습니다.';
                } else if (action === 'dismantle') {
                    const res = saveManager.dismantleWeapon(uid);
                    if (res.ok) this.bannerMsg = `🔨 무기 분해 완료! (+${res.goldGained}G 획득)`;
                }
                this.render();
            });
        });
    }
}

export const lobbyOverlay = new LobbyOverlay();
