import { createContext, useContext, type RefObject } from 'react';

/**
 * Ref to the scrollable element that hosts the active tab.
 *
 * The main tabs scroll inside their own `section`, not with the window, so
 * scroll-driven effects must attach to this element instead of the page.
 */
export const TabScrollContainerContext = createContext<RefObject<HTMLElement | null> | null>(null);

export function useTabScrollContainer() {
  return useContext(TabScrollContainerContext);
}
