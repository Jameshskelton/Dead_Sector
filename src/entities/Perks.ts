interface PerkDef {
  id: string;
  name: string;
  cost: number;
  color: string;
}

export const PERKS: Record<string, PerkDef> = {
  iron_blood: { id: 'iron_blood', name: 'IRON BLOOD', cost: 2500, color: '#7fb069' },
  rapid_hands: { id: 'rapid_hands', name: 'RAPID HANDS', cost: 3000, color: '#6fb7ff' },
  overdrive: { id: 'overdrive', name: 'OVERDRIVE', cost: 3500, color: '#ff9d4d' },
  marathon: { id: 'marathon', name: 'MARATHON', cost: 2000, color: '#b48fff' },
  last_stand: { id: 'last_stand', name: 'LAST STAND', cost: 4000, color: '#ff5d5d' },
  deadeye: { id: 'deadeye', name: 'DEADEYE', cost: 3500, color: '#ffd34d' },
};
