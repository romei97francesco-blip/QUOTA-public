import {
  createRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type UIEvent,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { TabScrollContainerContext } from '../lib/tabScroll';
import { TabActiveProvider } from '../lib/tabVisibility';
import { LoadingBlock } from './ui';

// Le quattro schede principali. Restano tutte montate insieme: i dati vengono
// caricati una volta sola e ogni scheda vede subito gli aggiornamenti fatti
// nelle altre, senza spinner quando si passa da una all'altra.
const Dashboard = lazy(() => import('../pages/Dashboard'));
const ShoppingList = lazy(() => import('../pages/ShoppingList'));
const Activity = lazy(() => import('../pages/Activity'));
const Profile = lazy(() => import('../pages/Profile'));

interface TabDef {
  path: string;
  label: string;
  Component: LazyExoticComponent<ComponentType>;
}

const TABS: TabDef[] = [
  { path: '/', label: 'Home', Component: Dashboard },
  { path: '/lista', label: 'Lista', Component: ShoppingList },
  { path: '/attivita', label: 'Attività', Component: Activity },
  { path: '/profilo', label: 'Profilo', Component: Profile },
];

// Query principale di ogni scheda: quando la scheda torna in primo piano la
// rinfreschiamo (solo se i dati sono vecchi) così restano aggiornati anche per
// le modifiche fatte da altri dispositivi, senza mostrare alcun caricamento.
const TAB_REFRESH_KEYS: (string[] | null)[] = [['overview'], ['shopping'], ['activity'], null];

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

/** Indice della scheda corrispondente al percorso (0 se non è una scheda). */
export function tabIndexForPath(pathname: string): number {
  const path = normalizePath(pathname);
  const index = TABS.findIndex((tab) => tab.path === path);
  return index === -1 ? 0 : index;
}

/** Vero se il percorso è una delle schede principali gestite dal pager. */
export function isTabPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return TABS.some((tab) => tab.path === path);
}

/**
 * Pager orizzontale delle schede principali.
 *
 * Usa lo scroll nativo con `scroll-snap`: il dito segue lo scorrimento senza
 * JavaScript per frame, lo snap è gestito dal browser e ogni scheda mantiene la
 * propria posizione di scroll. L'URL resta sincronizzato con la scheda visibile,
 * così i link della navigazione e il tasto indietro funzionano come sempre.
 */
export function TabPager() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeIndex = tabIndexForPath(location.pathname);
  // Il pager resta montato anche sulle sotto-pagine (spazio, form, …): lì è
  // nascosto ma continua a conservare lo scroll di ogni scheda e i suoi dati.
  const onTab = isTabPath(location.pathname);

  const viewportRef = useRef<HTMLDivElement>(null);
  // Un ref per ogni scheda: la scheda attiva non è l'unica a montare contenuti
  // (restano tutte montate), quindi ognuna deve vedere il proprio contenitore
  // scrollabile e non quello della scheda in primo piano.
  const sectionRefs = useMemo(() => TABS.map(() => createRef<HTMLElement>()), []);
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  // Indice della scheda effettivamente a schermo, ricavato dalla posizione di
  // scroll del pager. Segue lo swipe in tempo reale, mentre `activeIndex` (URL)
  // si aggiorna solo a scroll fermo: l'`inert` deve dipendere da questo, altrimenti
  // la scheda visibile resta bloccata per la finestra di debounce dopo lo swipe.
  const [visualIndex, setVisualIndex] = useState(activeIndex);
  const visualIndexRef = useRef(activeIndex);

  // Vero mentre stiamo muovendo il pager noi (tap sulla nav, indietro/avanti):
  // in quel momento lo scroll non deve riscrivere l'URL.
  const programmatic = useRef(false);
  const settleTimer = useRef<number | undefined>(undefined);
  const didMount = useRef(false);
  // Serve a capire se stiamo rientrando da una sotto-pagina: in quel caso il
  // pager era nascosto e va riallineato senza animazione.
  const wasOnTab = useRef(onTab);

  const commitIndex = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const width = el.clientWidth;
    if (width === 0) return;
    const index = Math.round(el.scrollLeft / width);
    if (index !== activeIndexRef.current && index >= 0 && index < TABS.length) {
      navigate(TABS[index].path, { replace: true });
    }
  }, [navigate]);

  // Allinea il pager all'URL: al primo paint salta subito alla scheda giusta,
  // poi anima quando si arriva da un tap sulla navigazione o dal tasto indietro.
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const target = activeIndex * el.clientWidth;
    // Rientrando da una sotto-pagina il pager era nascosto: allinea subito,
    // senza far vedere lo scorrimento attraverso le altre schede.
    const instant = !onTab || !wasOnTab.current;
    wasOnTab.current = onTab;
    if (Math.abs(el.scrollLeft - target) < 2) {
      didMount.current = true;
      return;
    }
    const behavior: ScrollBehavior = instant || !didMount.current ? 'auto' : 'smooth';
    didMount.current = true;
    programmatic.current = true;
    el.scrollTo({ left: target, behavior });
    // Rete di sicurezza per i browser senza `scrollend`: dopo un po' lo scroll
    // è comunque finito, quindi riabilitiamo la sincronizzazione dall'URL.
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      programmatic.current = false;
      commitIndex();
    }, 700);
  }, [activeIndex, onTab, commitIndex]);

  // Quando lo scroll si ferma, allinea l'URL alla scheda su cui è atterrato.
  const handleScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      // Aggiorna subito la scheda visibile (anche durante lo scroll
      // programmatico): così l'`inert` segue ciò che è a schermo e non resta
      // bloccato mentre l'URL si allinea.
      const el = event.currentTarget;
      const width = el.clientWidth;
      if (width > 0) {
        const index = Math.round(el.scrollLeft / width);
        if (index >= 0 && index < TABS.length && index !== visualIndexRef.current) {
          visualIndexRef.current = index;
          setVisualIndex(index);
        }
      }
      if (programmatic.current) return;
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(commitIndex, 90);
    },
    [commitIndex],
  );

  // Tap sulla nav, indietro/avanti: l'URL cambia e il pager si riallinea; la
  // scheda visibile deve seguirlo subito, senza aspettare il primo evento di
  // scroll (che su uno spostamento istantaneo può non arrivare).
  useLayoutEffect(() => {
    if (visualIndexRef.current !== activeIndex) {
      visualIndexRef.current = activeIndex;
      setVisualIndex(activeIndex);
    }
  }, [activeIndex]);

  // `scrollend` (dove disponibile) chiude subito la fase programmatica.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !('onscrollend' in el)) return;
    const clear = () => {
      programmatic.current = false;
    };
    el.addEventListener('scrollend', clear);
    return () => el.removeEventListener('scrollend', clear);
  }, []);

  // Rotazione o ridimensionamento: riallinea senza animazione.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      el.scrollTo({ left: activeIndexRef.current * el.clientWidth, behavior: 'auto' });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Rinfresca la query principale della scheda quando torna in primo piano.
  // Solo sulle schede: passando a una sotto-pagina non c'è nulla da rinfrescare.
  const firstActivation = useRef(true);
  useEffect(() => {
    if (!onTab) return;
    if (firstActivation.current) {
      firstActivation.current = false;
      return;
    }
    const key = TAB_REFRESH_KEYS[activeIndex];
    if (key) void queryClient.refetchQueries({ queryKey: key, stale: true });
  }, [activeIndex, onTab, queryClient]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  return (
    <div
      ref={viewportRef}
      onScroll={handleScroll}
      className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label="Schede"
    >
      {TABS.map((tab, index) => {
        const active = index === visualIndex;
        return (
          <section
            key={tab.path}
            ref={sectionRefs[index]}
            className="h-full w-full shrink-0 snap-start overflow-y-auto overflow-x-hidden overscroll-y-contain"
            aria-label={tab.label}
            inert={!active}
          >
            <div className="mx-auto w-full max-w-4xl px-4 pb-[calc(env(safe-area-inset-bottom)_+_8rem)] pt-6 md:pb-16">
              <TabScrollContainerContext.Provider value={sectionRefs[index]}>
                <TabActiveProvider active={active && onTab}>
                  <Suspense fallback={<LoadingBlock label="Carico…" />}>
                    <tab.Component />
                  </Suspense>
                </TabActiveProvider>
              </TabScrollContainerContext.Provider>
            </div>
          </section>
        );
      })}
    </div>
  );
}
