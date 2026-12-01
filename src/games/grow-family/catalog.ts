import { PartnerProfile, ShopItem, BuildingDef } from './types';

export const DATING_PROFILES: PartnerProfile[] = [
    {
        id: 'emma',
        name: 'Emma',
        age: 24,
        bio: 'Armastan head toitu, jalutuskäike pargis ja unistan suurest perest.',
        hairColor: 0x3b2314,
        dressColor: 0xec4899,
        affection: 15,
    },
    {
        id: 'sofia',
        name: 'Sofia',
        age: 26,
        bio: 'Arhitekt ja kohvisõber. Otsin tõsist suhet ja toredat kaaslast.',
        hairColor: 0x1c1917,
        dressColor: 0x8b5cf6,
        affection: 15,
    },
    {
        id: 'liisa',
        name: 'Liisa',
        age: 23,
        bio: 'Õpetaja, kes armastab lapsi, muusikat ja romantilisi õhtusööke.',
        hairColor: 0xd97706,
        dressColor: 0x10b981,
        affection: 15,
    },
];

export const SHOP_ITEMS: ShopItem[] = [
    { id: 'bread', name: 'Värske leib & piim', price: 15, category: 'food', hungerRestore: 30, description: 'Täidab nälja (+30%)' },
    { id: 'pasta', name: 'Õhtusöök kahele', price: 45, category: 'food', hungerRestore: 65, happinessRestore: 15, description: 'Maitsev eine (+65% nälg, +15% õnn)' },
    { id: 'double_bed', name: 'Suur abieluvoodi', price: 250, category: 'furniture', happinessRestore: 20, description: 'Vajalik abieluks ja intiimsuseks' },
    { id: 'baby_crib', name: 'Beebivoodi', price: 180, category: 'baby', happinessRestore: 15, description: 'Vajalik lapse saamiseks' },
    { id: 'toys', name: 'Mänguasjad lastele', price: 60, category: 'baby', happinessRestore: 30, description: 'Tõstab laste ja pere õnne (+30%)' },
];

export const CITY_BUILDINGS: BuildingDef[] = [
    { id: 'home', name: '🏠 Sinu Kodu', type: 'home', x: -35, z: -35, width: 18, depth: 16, height: 9, color: 0xfef3c7, accentColor: 0xd97706 },
    { id: 'restaurant', name: '🍽️ Restoran "Bella"', type: 'restaurant', x: 35, z: -35, width: 20, depth: 16, height: 10, color: 0xffe4e6, accentColor: 0xe11d48 },
    { id: 'grocery', name: '🛒 Toidupood', type: 'grocery', x: -35, z: 35, width: 22, depth: 18, height: 9, color: 0xdcfce7, accentColor: 0x16a34a },
    { id: 'furniture', name: '🛋️ Mööblipood', type: 'furniture', x: 35, z: 35, width: 24, depth: 18, height: 10, color: 0xe0f2fe, accentColor: 0x0284c7 },
    { id: 'office', name: '💼 Kontor (Töökoht)', type: 'office', x: 95, z: -35, width: 22, depth: 20, height: 26, color: 0xe2e8f0, accentColor: 0x3b82f6 },
    { id: 'hospital', name: '🏥 Haigla', type: 'hospital', x: 95, z: 35, width: 26, depth: 20, height: 16, color: 0xffffff, accentColor: 0xef4444 },
    { id: 'school', name: '🏫 Kool', type: 'school', x: -95, z: 35, width: 24, depth: 18, height: 11, color: 0xfef9c3, accentColor: 0xeab308 },
    { id: 'park', name: '🌳 Keskpark', type: 'park', x: -95, z: -35, width: 32, depth: 32, height: 0.2, color: 0x4ade80, accentColor: 0x15803d },
];

export const CHILD_NAMES_BOY = ['Karl', 'Oliver', 'Robin', 'Hugo', 'Sebastian'];
export const CHILD_NAMES_GIRL = ['Mia', 'Sofia', 'Emily', 'Laura', 'Hanna'];
