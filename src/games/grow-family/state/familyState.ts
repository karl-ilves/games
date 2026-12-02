import { FamilyGameState, PartnerProfile, ChildMember, ChildStage } from '../types';
import { CHILD_NAMES_BOY, CHILD_NAMES_GIRL, SHOP_ITEMS } from '../catalog';

export class FamilyStateManager {
    public state: FamilyGameState;

    constructor() {
        this.state = {
            money: 500,
            day: 1,
            timeOfDay: 9.0,
            playerNeeds: { hunger: 85, energy: 90, hygiene: 95, happiness: 80 },
            relationshipStage: 'single',
            partner: null,
            children: [],
            inventory: [],
            hasCrib: false,
            hasDoubleBed: false,
            inRestaurantDate: false,
            isPregnant: false,
            pregnancyDays: 0,
            ownedCar: null,
            inCar: false,
        };
    }

    public tick(dtSeconds: number): void {
        // 1 game hour = ~12 real seconds
        this.state.timeOfDay += dtSeconds / 12;
        if (this.state.timeOfDay >= 24) {
            this.state.timeOfDay -= 24;
            this.state.day += 1;
            this.advanceChildrenAge();
        }

        // Gradual needs decay
        this.state.playerNeeds.hunger = Math.max(0, this.state.playerNeeds.hunger - dtSeconds * 0.35);
        this.state.playerNeeds.energy = Math.max(0, this.state.playerNeeds.energy - dtSeconds * 0.25);
        this.state.playerNeeds.hygiene = Math.max(0, this.state.playerNeeds.hygiene - dtSeconds * 0.18);
        this.state.playerNeeds.happiness = Math.max(0, this.state.playerNeeds.happiness - dtSeconds * 0.15);
    }

    private advanceChildrenAge(): void {
        for (const child of this.state.children) {
            child.ageDays += 1;
            child.stage = this.computeChildStage(child.ageDays);
        }
    }

    private computeChildStage(ageDays: number): ChildStage {
        if (ageDays < 2) return 'baby';
        if (ageDays < 5) return 'toddler';
        if (ageDays < 9) return 'kid';
        if (ageDays < 14) return 'teen';
        return 'adult';
    }

    public startDating(profile: PartnerProfile): string {
        this.state.partner = { ...profile, affection: 25 };
        this.state.relationshipStage = 'dating';
        return `Kutsusid ${profile.name} kohtingule! Minge koos Restorani "Bella" või rääkige omavahel.`;
    }

    public interactWithPartner(action: 'hug' | 'kiss' | 'talk' | 'hold_hands' | 'date_dinner' | 'become_bf_gf' | 'marry' | 'intimate'): { ok: boolean; msg: string } {
        const p = this.state.partner;
        if (!p) return { ok: false, msg: 'Sul pole veel kaaslast! Ava Telefon -> Dating App.' };

        if (action === 'talk') {
            p.affection = Math.min(100, p.affection + 8);
            this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 8);
            return { ok: true, msg: `Rääkisid ${p.name}ga toredast päevast! 💬 (Lähedus: ${p.affection}%)` };
        }

        if (action === 'hold_hands') {
            p.affection = Math.min(100, p.affection + 12);
            this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 12);
            return { ok: true, msg: `Hoiate ${p.name}ga käest kinni! 🤝❤️ (Lähedus: ${p.affection}%)` };
        }

        if (action === 'hug') {
            p.affection = Math.min(100, p.affection + 10);
            this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 10);
            return { ok: true, msg: `Kallistasid ${p.name}t! ❤️ (Lähedus: ${p.affection}%)` };
        }

        if (action === 'kiss') {
            if (p.affection < 20) return { ok: false, msg: `${p.name} tahab enne natuke lähedust (kallista või minge kohtingule).` };
            p.affection = Math.min(100, p.affection + 15);
            this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 15);
            return { ok: true, msg: `Suudlesid ja tegid musi ${p.name}le! 💋 (Lähedus: ${p.affection}%)` };
        }

        if (action === 'date_dinner') {
            if (this.state.money < 40) return { ok: false, msg: 'Restoranis õhtusöök maksab 40€!' };
            this.state.money -= 40;
            p.affection = Math.min(100, p.affection + 25);
            this.state.playerNeeds.hunger = Math.min(100, this.state.playerNeeds.hunger + 50);
            this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 20);
            return { ok: true, msg: `Romantiline õhtusöök restoranis õnnestus! 🍽️❤️ (Lähedus: ${p.affection}%)` };
        }

        if (action === 'become_bf_gf') {
            if (this.state.relationshipStage !== 'dating') return { ok: false, msg: 'Saate BF/GF olla pärast kohtingut.' };
            if (p.affection < 50) return { ok: false, msg: `Lähedust peab olema vähemalt 50% (hetkel ${p.affection}%).` };
            this.state.relationshipStage = 'bf_gf';
            return { ok: true, msg: `Palju õnne! Sina ja ${p.name} olete nüüd BF & GF! 💕` };
        }

        if (action === 'marry') {
            if (this.state.relationshipStage !== 'bf_gf') return { ok: false, msg: 'Peate enne olema BF & GF!' };
            if (p.affection < 80) return { ok: false, msg: `Abiellumiseks peab lähedus olema vähemalt 80% (hetkel ${p.affection}%).` };
            if (this.state.money < 150) return { ok: false, msg: 'Abielusõrmused ja pulm maksavad 150€!' };
            this.state.money -= 150;
            this.state.relationshipStage = 'married';
            return { ok: true, msg: `💍 Palju õnne! Sina ja ${p.name} olete nüüd Mees ja Naine!` };
        }

        if (action === 'intimate') {
            if (this.state.relationshipStage !== 'married') {
                return { ok: false, msg: 'Peate enne olema Mees ja Naine (abielus)!' };
            }
            if (p.affection < 85) {
                return { ok: false, msg: `${p.name} pole veel valmis — kallista ja suudle teda rohkem (lähedus ${p.affection}% / 85%).` };
            }
            if (this.state.isPregnant) {
                return { ok: false, msg: `${p.name} on juba rase! Minge Haiglasse sünnitama.` };
            }
            this.state.playerNeeds.energy = Math.max(0, this.state.playerNeeds.energy - 15);
            this.state.playerNeeds.happiness = 100;
            const conceived = Math.random() < 0.45;
            if (!conceived) {
                return {
                    ok: true,
                    msg: `❤️ Veetsite ilusa hetke koos, kuid seekord ei jäänud ${p.name} veel rasedaks. Proovige uuesti!`,
                };
            }
            this.state.isPregnant = true;
            this.state.pregnancyDays = 1;
            return {
                ok: true,
                msg: `🤰❤️ Palju õnne! ${p.name} jäi rasedaks! Minge Haiglasse sünnitama!`,
            };
        }

        return { ok: false, msg: 'Tundmatu tegevus.' };
    }

    public giveBirth(): { ok: boolean; msg: string } {
        if (!this.state.isPregnant || !this.state.partner) {
            return { ok: false, msg: 'Hetkel pole keegi rase.' };
        }
        this.state.isPregnant = false;
        this.state.pregnancyDays = 0;
        const child = this.spawnChild();
        return {
            ok: true,
            msg: `🏥👶 Palju õnne! Haiglas sündis teile laps: ${child.name} (${child.gender === 'boy' ? 'poiss' : 'tüdruk'})!`,
        };
    }

    public buyCar(carName: string, price: number): { ok: boolean; msg: string } {
        if (this.state.money < price) return { ok: false, msg: `Pole piisavalt raha (vaja ${price}€).` };
        this.state.money -= price;
        this.state.ownedCar = carName;
        this.state.inCar = true;
        return { ok: true, msg: `🚗 Ostsid auto: ${carName}! Sõidad nüüd autoga!` };
    }

    public toggleCar(): { ok: boolean; msg: string } {
        if (!this.state.ownedCar) return { ok: false, msg: 'Sul pole veel autot! Osta auto Telefon -> Autod äpist.' };
        this.state.inCar = !this.state.inCar;
        return { ok: true, msg: this.state.inCar ? `🚗 Istusid autosse (${this.state.ownedCar})` : '🚶 Tulid autost välja' };
    }

    private spawnChild(): ChildMember {
        const isBoy = Math.random() < 0.5;
        const pool = isBoy ? CHILD_NAMES_BOY : CHILD_NAMES_GIRL;
        const name = pool[this.state.children.length % pool.length];
        const child: ChildMember = {
            id: `child_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name,
            gender: isBoy ? 'boy' : 'girl',
            ageDays: 0,
            stage: 'baby',
            needs: { hunger: 100, energy: 100, hygiene: 100, happiness: 100 },
        };
        this.state.children.push(child);
        return child;
    }

    public buyItem(itemId: string): { ok: boolean; msg: string } {
        const item = SHOP_ITEMS.find((i) => i.id === itemId);
        if (!item) return { ok: false, msg: 'Toodet ei leitud.' };
        if (this.state.money < item.price) return { ok: false, msg: `Pole piisavalt raha (vaja ${item.price}€).` };

        this.state.money -= item.price;
        if (item.category === 'food') {
            this.state.playerNeeds.hunger = Math.min(100, this.state.playerNeeds.hunger + (item.hungerRestore || 30));
            if (item.happinessRestore) {
                this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + item.happinessRestore);
            }
            return { ok: true, msg: `Ostsid ja sõid: ${item.name}!` };
        }
        if (item.id === 'baby_crib') this.state.hasCrib = true;
        if (item.id === 'double_bed') this.state.hasDoubleBed = true;
        this.state.inventory.push(item.id);
        return { ok: true, msg: `Ostsid: ${item.name}!` };
    }

    public workShift(): string {
        const earned = 120;
        this.state.money += earned;
        this.state.playerNeeds.energy = Math.max(0, this.state.playerNeeds.energy - 25);
        this.state.playerNeeds.hunger = Math.max(0, this.state.playerNeeds.hunger - 20);
        this.state.timeOfDay = (this.state.timeOfDay + 4) % 24;
        return `💼 Töötasid kontoris 4 tundi ja teenisid +${earned}€!`;
    }

    public sleepAtHome(): string {
        this.state.playerNeeds.energy = 100;
        this.state.playerNeeds.hygiene = Math.min(100, this.state.playerNeeds.hygiene + 20);
        this.state.timeOfDay = 8.0;
        this.state.day += 1;
        this.advanceChildrenAge();
        return `😴 Magasid hästi! Algas uus päev (${this.state.day}. päev).`;
    }

    public restAtHome(): string {
        this.state.playerNeeds.energy = Math.min(100, this.state.playerNeeds.energy + 35);
        this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 10);
        return '🛋️ Puhkasid voodis (+35% energia, +10% õnn).';
    }

    public orderRestaurantFood(name: string, price: number, hunger: number, affection: number): { ok: boolean; msg: string } {
        if (this.state.money < price) return { ok: false, msg: `Pole piisavalt raha (vaja ${price}€).` };
        this.state.money -= price;
        this.state.playerNeeds.hunger = Math.min(100, this.state.playerNeeds.hunger + hunger);
        this.state.playerNeeds.happiness = Math.min(100, this.state.playerNeeds.happiness + 15);
        if (this.state.partner) {
            this.state.partner.affection = Math.min(100, this.state.partner.affection + affection);
        }
        return { ok: true, msg: `🍽️ Tellisite: ${name}! (+${hunger}% nälg${this.state.partner ? `, +${affection}% lähedus` : ''})` };
    }
}
