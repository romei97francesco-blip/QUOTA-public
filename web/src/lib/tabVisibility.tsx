import { createContext, useContext, type ReactNode } from 'react';

/**
 * Dice a una scheda se è quella attualmente visibile.
 *
 * Il pager tiene montate tutte le schede principali (così i dati sono sempre
 * caldi e lo swipe è istantaneo). Le pagine che reagiscono ai cambi di dati —
 * aprire un pannello, far partire una celebrazione — devono sapere quando sono
 * a schermo per non agire mentre sono fuori vista.
 */
const TabActiveContext = createContext(true);

export function TabActiveProvider({ active, children }: { active: boolean; children: ReactNode }) {
  return <TabActiveContext.Provider value={active}>{children}</TabActiveContext.Provider>;
}

export function useTabActive(): boolean {
  return useContext(TabActiveContext);
}
