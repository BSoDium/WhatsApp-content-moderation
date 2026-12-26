import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';
import { useControlData } from '@/lib/useControlData';
import { useStableCallback } from '@/lib/useStableCallback';
import { useStats } from '@/lib/useStats';
import { useStrikeLimits } from '@/lib/useStrikeLimits';
import { useWhatsAppOutage } from '@/lib/useWhatsAppOutage';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useTileGlide } from '@/lib/useTileGlide';
import { useTitleBarArea } from '@/lib/useTitleBarArea';
import { useViewportWidth } from '@/lib/useViewportWidth';
import { browsingListPane, detailPaneTarget, isWideViewport, listPaneTarget, PANE_SIDE_PADDING_PX } from '@/lib/paneLayout';
import { useAppUpdate } from '@/lib/useAppUpdate';
import { useAnimatePanes } from '@/lib/useAnimatePanes';
import { useJustChanged } from '@/lib/useJustChanged';
import { EMPHASIZED_DECELERATE_EASE, PANE_MOVE_S, TITLE_BAR_MORPH } from '@/lib/paneMotion';
import { titleBarRowInsets, titleBarRowTop, type TitleBarArea } from '@/lib/titleBar';
import { useMeta } from '@/lib/useMeta';
import { useShadowMode } from '@/lib/useShadowMode';
import { warmGlassControls } from '@/lib/warmGlassControls';
import { clamp01, useScrollLinkedStyle } from '@/lib/useScrollLinkedStyle';
import { saveFeedback } from '@/lib/saveFeedback';
import { useSaveFeedback } from '@/lib/useSaveFeedback';
import { numbersOf } from '@/lib/contact';
import { openingScrollTop } from '@/lib/pageScroll';
import { planPopState } from '@/lib/popStatePlan';
import { historyIndex, popUrlStateIfPrevious, readUrlState, sameUrlState, toUrlState, writeUrlState, type PanelName, type UrlState } from '@/lib/urlState';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ContactList } from '@/components/ContactList';
import { BottomEdgeFade } from '@/components/BottomEdgeFade';
import { ContactDetailPanel, type ContactDetailPanelHandle } from '@/components/ContactDetailPanel';
import { OverviewStats } from '@/components/OverviewStats';
import { ActivityPanel } from '@/components/ActivityPanel';
import { DiagnosticsPopover } from '@/components/DiagnosticsPopover';
import { SignedInUserSkeleton } from '@/components/SignedInUser';
import { PanelToolbar } from '@/components/PanelToolbar';
import { PHONE_TITLE_BAR_PX, PhoneTitleBar } from '@/components/PhoneTitleBar';
import { PolicyEditor } from '@/components/PolicyEditor';
import { SaveStatus } from '@/components/SaveStatus';
import { SaveToast } from '@/components/SaveToast';
import { SettingsPanel } from '@/components/SettingsPanel';
import { BannerReveal } from '@/components/BannerReveal';
import { WhatsAppOutageBanner } from '@/components/WhatsAppOutageBanner';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ShadowModeBanner } from '@/components/ShadowModeBanner';
import { UnsavedChangesDialog } from '@/components/UnsavedChangesDialog';

// Matches Tailwind's `lg:` breakpoint, where list/detail split side by side.
const DESKTOP_QUERY = '(min-width: 1024px)';

// In pixels, like the title bar's offsets: Motion can't move between two units, and would jump.
const HEADER_PT_BROWSING = 80;
const HEADER_PT_OPEN = 24;
const HEADER_PT_MOBILE = 16;
const FADE_RANGE_PX = 32;
// The small title fades in over this much scrolling, around the point where the large one leaves the screen.
const TITLE_FADE_RANGE_PX = 16;

const MOVE_TRANSITION = { duration: PANE_MOVE_S, ease: EMPHASIZED_DECELERATE_EASE };
const FADE_TRANSITION = { duration: PANE_MOVE_S, ease: EMPHASIZED_DECELERATE_EASE };
// A little longer than the move, so that nothing is cut short on a dropped frame.
const TITLE_BAR_SWITCH_MS = PANE_MOVE_S * 1000 + 100;
// By now a closing contact has covered 98% of its way, and waiting for the rest would only feel slow.
const GHOSTS_MS = 400;
// Not its side margins: Motion moves those, and a transition on top would trail behind it.
const ROW_MORPH = cn(TITLE_BAR_MORPH, 'in-data-title-bar-switching:transition-[margin-bottom]');
const TITLE_BAR_OFFSET_MORPH = `margin-top ${PANE_MOVE_S}s cubic-bezier(${EMPHASIZED_DECELERATE_EASE.join()}), padding-top ${PANE_MOVE_S}s cubic-bezier(${EMPHASIZED_DECELERATE_EASE.join()})`;
const INSTANT_TRANSITION = { duration: 0 };

type PageName = PanelName | 'contacts';

const PAGE_HEADINGS: Record<PageName, { title: string; description: string }> = {
  contacts: { title: 'Curtain', description: 'Flip a switch to moderate a contact, or tap their name for detailed controls.' },
  settings: { title: 'Settings', description: 'Changes are saved automatically.' },
  policy: { title: 'Moderation policy', description: "The rules every message is judged against. Exceptions for one person go on that contact's page." },
  activity: { title: 'Moderation activity', description: 'Every message this app has classified, warned about or deleted.' },
};
// One word and one line each: a large title that wraps, or a page that starts lower than the last one, is what makes a phone header look unplanned.
const PHONE_HEADINGS: typeof PAGE_HEADINGS = {
  contacts: { title: 'Curtain', description: 'Flip a switch to moderate a contact.' },
  settings: { title: 'Settings', description: 'Changes are saved automatically.' },
  policy: { title: 'Policy', description: 'The rules every message is judged by.' },
  activity: { title: 'Activity', description: 'Every message the app has checked.' },
};

const NO_INSETS = { left: 0, right: 0 };

function headerPaddingTarget(isDesktop: boolean, compact: boolean, titleBar: TitleBarArea | null) {
  if (!isDesktop) return { paddingTop: HEADER_PT_MOBILE };
  if (titleBar) return { paddingTop: titleBarRowTop(titleBar) };
  return { paddingTop: compact ? HEADER_PT_OPEN : HEADER_PT_BROWSING };
}

function App() {
  const initialUrlState = useMemo(() => readUrlState(), []);
  const {
    contacts,
    contactsLoaded,
    roster,
    selectedId,
    setSelectedId,
    error,
    setMonitored,
    runCommand,
    blockContact,
    setEscalation,
    setContext,
    setAbout,
    setCallNuisanceThreshold,
    setBlockBackoffMax,
    mergeContact,
    separateNumber,
    initialLoadComplete,
    lastRefreshedAt,
    streamLive,
  } = useControlData(initialUrlState.contactId);
  const unblockContact = useCallback(
    async (contactId: string) => {
      await runCommand(contactId, 'unblock');
    },
    [runCommand],
  );
  const { meta, settled: metaSettled } = useMeta();
  const { shadowMode, settled: shadowModeSettled } = useShadowMode();
  const outage = useWhatsAppOutage();
  const updateAvailable = useAppUpdate();
  const strikeLimits = useStrikeLimits();
  const { stats, error: statsError, refresh: refreshStats } = useStats();
  const [openPanel, setOpenPanelState] = useState<PanelName | null>(initialUrlState.openPanel);
  const [activityContactId, setActivityContactId] = useState<string | null>(initialUrlState.activityContactId);
  // Bumped on every request for the Activity page, so it remounts with that request's contact filter.
  const [activitySeq, setActivitySeq] = useState(0);
  const [policyDraft, setPolicyDraft] = useState<string | null>(null);
  const saveFeedbackState = useSaveFeedback();

  useEffect(warmGlassControls, []);

  const selectedContact = contacts.find((contact) => selectedId !== null && numbersOf(contact).includes(selectedId)) ?? null;
  const contactName = (contactId: string) => contacts.find((contact) => contact.id === contactId)?.name;
  // Driven by the id, not the resolved contact, so a deep-linked load doesn't animate open once contacts arrive. The contact belongs to the Contacts page: another page hides it, and coming back shows it again, draft included.
  const panelOpen = selectedId !== null && openPanel === null;

  // A stale deep-link id is corrected in place: making it a back stop would trap the back button on a link that instantly undoes itself.
  const replaceNextUrlWrite = useRef(false);
  useEffect(() => {
    if (contactsLoaded && contacts.length > 0 && selectedId !== null && !selectedContact) {
      replaceNextUrlWrite.current = true;
      setSelectedId(null);
    }
  }, [contactsLoaded, contacts, selectedId, selectedContact, setSelectedId]);

  const detailPanelRef = useRef<ContactDetailPanelHandle>(null);
  // `undefined` = nothing pending; `null` or an id = the selection change awaiting the user's choice.
  const [pendingSelection, setPendingSelection] = useState<string | null | undefined>(undefined);
  const [confirmSaving, setConfirmSaving] = useState(false);
  const [displayedContact, setDisplayedContact] = useState(selectedContact);

  // Set when a back/forward navigation was undone pending the dialog, so confirming lands on the full entry (panel included) and not just its contact.
  const pendingUrlTarget = useRef<UrlState | null>(null);

  function requestSelectContact(nextId: string | null) {
    // Re-selecting the open contact isn't navigation; prompting there would let a reflexive Discard wipe a live edit.
    if (nextId === selectedId) return;
    if (detailPanelRef.current?.hasUnsavedChanges()) {
      pendingUrlTarget.current = null;
      setPendingSelection(nextId);
      return;
    }
    navigateToContact(nextId);
  }

  // Closing steps back in history when that is where the user came from, so the in-page arrow and the browser's back button behave the same.
  function navigateToContact(nextId: string | null) {
    const closingToPrevious = nextId === null && popUrlStateIfPrevious(toUrlState(null, openPanel, activityContactId));
    if (!closingToPrevious) setSelectedId(nextId);
  }

  function continueNavigation(nextId: string | null, urlTarget: UrlState | null) {
    if (urlTarget) applyUrlState(urlTarget);
    else navigateToContact(nextId);
    pendingUrlTarget.current = null;
    setPendingSelection(undefined);
  }

  async function confirmSaveAndContinue() {
    // Captured before the await: the dialog can be dismissed mid-save, which would leave a stale target.
    const target = pendingSelection;
    const urlTarget = pendingUrlTarget.current;
    setConfirmSaving(true);
    const ok = await detailPanelRef.current?.save();
    setConfirmSaving(false);
    if (ok) continueNavigation(target ?? null, urlTarget);
  }

  function confirmDiscardAndContinue() {
    detailPanelRef.current?.discard();
    continueNavigation(pendingSelection ?? null, pendingUrlTarget.current);
  }

  // Browsers ignore a custom message here and show their own prompt.
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (policyDraft !== null || detailPanelRef.current?.hasUnsavedChanges()) event.preventDefault();
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [policyDraft]);

  const saveToast = (shown: boolean) => (
    <SaveToast state={saveFeedbackState} shown={shown} onDismiss={saveFeedback.dismissFailures} onUpdate={updateAvailable ? () => window.location.reload() : undefined} />
  );

  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const viewportWidth = useViewportWidth();
  const isWide = isDesktop && isWideViewport(viewportWidth);
  const [searchSlot, setSearchSlot] = useState<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();
  const titleBar = useTitleBarArea();
  // The header's top row shares the title bar with the window buttons on desktop widths. Narrower windows keep the whole page below it.
  const inTitleBar = isDesktop && titleBar !== null;
  // On desktop the detail pane is only reachable by keyboard/screen reader once its open transition completes.
  const [desktopDetailReady, setDesktopDetailReady] = useState(panelOpen);
  useEffect(() => {
    if (!panelOpen) setDesktopDetailReady(false);
  }, [panelOpen]);
  const detailInteractive = isDesktop ? desktopDetailReady : panelOpen;
  // Whether the pane still takes room from the page: true until it has slid out again. A phone's pane takes none.
  const [paneBesidePage, setPaneBesidePage] = useState(panelOpen);
  useEffect(() => {
    if (panelOpen || !isDesktop) setPaneBesidePage(isDesktop && panelOpen);
  }, [panelOpen, isDesktop]);

  // Set in the render that opens a page over a contact, and until the pane is out of the way.
  const paneClosing = isDesktop && paneBesidePage && !panelOpen;
  const ghosted = useJustChanged(panelOpen, GHOSTS_MS) && paneClosing;

  const listPaneRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  // `--fade` lives on the sticky block, not the scroller: a custom property is inherited, so setting it higher up restyles every contact row on each frame.
  const stickyRef = useRef<HTMLDivElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleBarRef = useRef<HTMLDivElement>(null);
  const contactsScrollTop = useRef(0);
  const leavingScrollTop = useRef(0);
  // How far down the pane the KPI tiles end, which only the contacts page and Activity have.
  const tilesEnd = useRef(0);
  const captureTiles = useTileGlide(listPaneRef, openPanel);

  // Every page change goes through here: what is on screen can only be measured before React replaces it.
  function setOpenPanel(panel: PanelName | null) {
    const pane = listPaneRef.current;
    if (pane && panel !== openPanel) {
      captureTiles();
      leavingScrollTop.current = pane.scrollTop;
      if (openPanel === null) {
        contactsScrollTop.current = pane.scrollTop;
        tilesEnd.current = (headerRef.current?.offsetHeight ?? 0) + (overviewRef.current?.offsetHeight ?? 0);
      }
    }
    setOpenPanelState(panel);
  }

  // Mobile only: the pane scrolls as a whole. The small title takes over once the large one is gone, and the search field sticks under it once the KPIs are too.
  const applyFade = useCallback(
    (scroller: HTMLElement) => {
      const largeTitle = titleRef.current?.getBoundingClientRect();
      const titleLeft = largeTitle ? largeTitle.bottom - scroller.getBoundingClientRect().top : 0;
      titleBarRef.current?.style.setProperty('--title', String(clamp01((TITLE_FADE_RANGE_PX / 2 - titleLeft) / TITLE_FADE_RANGE_PX)));
      if (openPanel !== null) return;
      contactsScrollTop.current = scroller.scrollTop;
      const pastOverview = scroller.scrollTop + PHONE_TITLE_BAR_PX - (headerRef.current?.offsetHeight ?? 0) - (overviewRef.current?.offsetHeight ?? 0);
      stickyRef.current?.style.setProperty('--fade', String(clamp01(pastOverview / FADE_RANGE_PX)));
    },
    [openPanel],
  );
  const previousPanel = useRef(openPanel);
  useLayoutEffect(() => {
    const from = previousPanel.current;
    previousPanel.current = openPanel;
    if (isDesktop) return;
    const showsTiles = (panel: PanelName | null) => panel === null || panel === 'activity';
    const top = openingScrollTop({
      leaving: leavingScrollTop.current,
      saved: openPanel === null ? contactsScrollTop.current : 0,
      sharesTiles: from !== openPanel && showsTiles(from) && showsTiles(openPanel),
      tilesEnd: tilesEnd.current,
    });
    listPaneRef.current?.scrollTo(0, top);
  }, [isDesktop, openPanel]);
  useScrollLinkedStyle(listPaneRef, !isDesktop, applyFade);
  useEffect(() => {
    if (isDesktop) stickyRef.current?.style.removeProperty('--fade');
  }, [isDesktop]);

  function showPanel(panel: PanelName, contactId: string | null = null) {
    if (panel === 'activity') {
      setActivitySeq((prev) => prev + 1);
      setActivityContactId(contactId);
    }
    setOpenPanel(panel);
  }

  function closePanel() {
    if (!popUrlStateIfPrevious(toUrlState(selectedId, null, null))) setOpenPanel(null);
  }

  // One identity each, so the memoized list sits out the renders a page switch causes.
  const selectContact = useStableCallback(requestSelectContact);
  const viewHistory = useStableCallback((contactId: string) => showPanel('activity', contactId));

  const currentUrl = toUrlState(selectedId, openPanel, activityContactId);

  function applyUrlState(target: UrlState) {
    setSelectedId(target.contactId);
    if (target.openPanel === null) {
      setOpenPanel(null);
    } else if (!sameUrlState(target, { ...currentUrl, contactId: target.contactId })) {
      showPanel(target.openPanel, target.activityContactId);
    }
  }

  const urlWriteCount = useRef(0);
  const lastHistoryIndex = useRef(historyIndex());
  useEffect(() => {
    const replace = urlWriteCount.current === 0 || replaceNextUrlWrite.current;
    urlWriteCount.current += 1;
    replaceNextUrlWrite.current = false;
    writeUrlState(toUrlState(selectedId, openPanel, activityContactId), replace ? 'replace' : 'push');
    lastHistoryIndex.current = historyIndex();
  }, [selectedId, openPanel, activityContactId]);

  // The browser's back/forward buttons: re-derive state from the URL the entry carries. An Effect Event, so it always sees the latest state without re-subscribing every render.
  const handlePopState = useEffectEvent(() => {
    const target = readUrlState();
    const index = historyIndex();
    const previousIndex = lastHistoryIndex.current;
    lastHistoryIndex.current = index;

    const plan = planPopState({ target, current: currentUrl, hasUnsavedDraft: Boolean(detailPanelRef.current?.hasUnsavedChanges()), previousIndex, index });
    if (plan.kind === 'ignore') return;
    if (plan.kind === 'confirm') {
      if (plan.undoDelta !== 0) window.history.go(plan.undoDelta);
      pendingUrlTarget.current = target;
      setPendingSelection(target.contactId);
      return;
    }
    applyUrlState(target);
  });
  useEffect(() => {
    const listener = () => handlePopState();
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);

  const moveTransition = reduceMotion ? INSTANT_TRANSITION : MOVE_TRANSITION;
  // Pane geometry also changes on viewport resizes, which must track the window rather than lag behind it; only an open/close is worth animating.
  const paneTransition = useAnimatePanes(panelOpen, titleBar !== null, viewportWidth) ? moveTransition : INSTANT_TRANSITION;
  const titleBarSwitching = useJustChanged(titleBar !== null, TITLE_BAR_SWITCH_MS);
  // Banners present with the first data are part of the settled layout; only later ones animate.
  const initialDataSettled = contactsLoaded && metaSettled && shadowModeSettled;
  const fadeTransition = reduceMotion ? INSTANT_TRANSITION : FADE_TRANSITION;

  // Keeps the last contact rendered until the close transition finishes (Framer Motion on desktop, 250ms CSS on mobile).
  useLayoutEffect(() => {
    if (selectedContact) {
      setDisplayedContact(selectedContact);
      return;
    }
    const closeMs = (isDesktop ? moveTransition.duration : 0.25) * 1000;
    const timeoutId = setTimeout(() => setDisplayedContact(null), closeMs);
    return () => clearTimeout(timeoutId);
  }, [selectedContact, isDesktop, moveTransition]);
  const displayedEntry = displayedContact ? roster.find((entry) => entry.id === displayedContact.id) : undefined;

  const listPane = listPaneTarget(isDesktop, panelOpen, viewportWidth);
  const rowInsets =
    inTitleBar && typeof listPane.width === 'number'
      ? titleBarRowInsets(titleBar, listPane.marginLeft + PANE_SIDE_PADDING_PX, listPane.marginLeft + listPane.width - PANE_SIDE_PADDING_PX)
      : NO_INSETS;

  // What a page's text is laid out at behind its ghosts while a contact closes, see `GhostSwap`.
  const pageWidth = { '--page-width': `${browsingListPane(viewportWidth).width}px` } as CSSProperties;

  const heading = (isDesktop ? PAGE_HEADINGS : PHONE_HEADINGS)[openPanel ?? 'contacts'];

  return (
    <TooltipProvider>
      {/* A failed save stays on screen, so every page gets room to scroll its last controls clear of the pill. */}
      <div style={pageWidth} className={cn('relative min-h-screen overflow-x-hidden bg-background text-foreground', (saveFeedbackState.failures.length > 0 || updateAvailable) && '[--pill-room:4rem]')}>
        {/* The detail pane below is deliberately not a flex item: an absolutely positioned one with a percentage right/width resolves against the wrong containing block in Chrome under this row's overflow-hidden. */}
        <div className="flex min-h-screen">
          <motion.section
            ref={listPaneRef}
            initial={false}
            animate={listPane}
            transition={paneTransition}
            style={{ ...(titleBar && !isDesktop && { marginTop: titleBar.height, height: `calc(100vh - ${titleBar.height}px)` }), ...(titleBarSwitching && { transition: TITLE_BAR_OFFSET_MORPH }) }}
            className="isolate mt-(--safe-top) flex h-[calc(100vh-var(--safe-top))] w-full flex-col overflow-x-hidden overflow-y-auto scroll-pb-(--keyboard-height) pr-(--safe-right) pl-(--safe-left) [overflow-anchor:none] lg:min-w-[500px] lg:overflow-visible"
          >
            {!isDesktop && <PhoneTitleBar ref={titleBarRef} title={heading.title} />}
            <motion.div
              ref={headerRef}
              data-title-bar-switching={titleBarSwitching ? '' : undefined}
              initial={false}
              animate={headerPaddingTarget(isDesktop, panelOpen || isWide, titleBar)}
              transition={paneTransition}
              className="@container/header relative flex-none has-data-glass-expanded:z-30 px-4 pb-4 lg:px-8"
            >
              <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
                {(!metaSettled || (meta && (meta.user || !meta.authRequired))) && (
                  <motion.div
                    initial={false}
                    animate={{ marginLeft: rowInsets.left }}
                    transition={paneTransition}
                    className={cn('col-start-2 row-start-1 flex min-w-0 self-center lg:col-start-1 lg:mb-4', ROW_MORPH, inTitleBar && 'lg:mb-6')}
                  >
                    {/* Its own box, as wide as the pill: the rest of the cell must still move the window. */}
                    <div className="flex min-w-0 [app-region:no-drag]">
                      {meta ? <DiagnosticsPopover user={meta.user} lastRefreshedAt={lastRefreshedAt} streamLive={streamLive} compact={inTitleBar} /> : <SignedInUserSkeleton compact={inTitleBar} />}
                    </div>
                  </motion.div>
                )}
                <h1
                  ref={titleRef}
                  className={cn(
                    'col-start-1 row-start-1 min-w-0 truncate text-[2.125rem] leading-tight font-bold tracking-tight lg:col-span-2 lg:row-start-2 lg:mb-1 lg:text-2xl lg:font-semibold lg:tracking-normal',
                    paneClosing && openPanel !== null && 'animate-in duration-200 fade-in-0',
                  )}
                >
                  {heading.title}
                </h1>
                <p
                  className={cn(
                    'col-span-2 col-start-1 row-start-2 text-[0.9375rem] leading-snug text-muted-foreground lg:row-start-3 lg:text-base lg:leading-relaxed',
                    isWide && openPanel === null && 'max-w-[35.5rem]',
                    openPanel !== null && 'lg:w-[calc(var(--page-width)-4rem)] transition-opacity duration-250',
                    // Too long for the narrow page, and with the ghosts it would be the only text there.
                    openPanel !== null && ghosted && 'opacity-0 duration-0',
                  )}
                >
                  {heading.description}
                </p>
                {isDesktop && (
                  <motion.div
                    initial={false}
                    animate={{ marginRight: rowInsets.right }}
                    transition={paneTransition}
                    className={cn('col-start-2 row-start-1 mb-4 flex justify-end', ROW_MORPH, inTitleBar && 'mb-6 [app-region:no-drag]')}
                  >
                    <PanelToolbar placement={inTitleBar ? 'title-bar' : 'header'} morphing={titleBarSwitching} openPanel={openPanel} onSelect={(panel) => (panel ? showPanel(panel) : closePanel())} />
                  </motion.div>
                )}
                {/* Takes what the description leaves, up to the width of the tab bar above it. */}
                {isWide && <div ref={setSearchSlot} hidden={openPanel !== null} className="absolute right-0 bottom-0 w-[clamp(15rem,100cqw-36rem,28rem)]" />}
              </div>
              {/* Remounted by each page, so a banner that doesn't belong on it is simply not there, rather than folding away after the page has changed. */}
              <AnimatePresence key={openPanel ?? 'contacts'} initial={false}>
                {outage && (
                  <BannerReveal key="whatsapp-outage-banner" animate={initialDataSettled}>
                    <WhatsAppOutageBanner outage={outage} />
                  </BannerReveal>
                )}
                {/* In Settings the switch's own row says it. */}
                {shadowMode && openPanel !== 'settings' && (
                  <BannerReveal key="shadow-mode-banner" animate={initialDataSettled}>
                    <ShadowModeBanner onOpenSettings={() => showPanel('settings')} />
                  </BannerReveal>
                )}
                {/* The other pages report what they failed to load themselves. */}
                {error && openPanel === null && (
                  <BannerReveal key="error-banner" animate={initialDataSettled}>
                    <ErrorBanner error={error} />
                  </BannerReveal>
                )}
              </AnimatePresence>
            </motion.div>
            <div className="relative flex-none lg:min-h-0 lg:flex-1 lg:overflow-x-clip">
              {/* Hidden rather than unmounted, so the search and the scroll position survive a look at another page. Not with
                  `visibility`: each row's own transitions delay it, and the list shows through the next page. */}
              <div
                role="tabpanel"
                aria-label="Contacts"
                inert={openPanel !== null}
                className={cn('px-4 lg:absolute lg:inset-0 lg:flex lg:flex-col lg:px-8', openPanel && 'max-lg:hidden lg:opacity-0', openPanel && paneClosing && 'transition-opacity duration-150')}
              >
                <div ref={overviewRef} className="flex-none pb-4">
                  <OverviewStats stats={stats} error={statsError} onRetry={refreshStats} />
                </div>
                <ContactList
                  contacts={contacts}
                  roster={roster}
                  strikeLimits={strikeLimits}
                  selectedId={selectedId}
                  onSelect={selectContact}
                  onToggle={setMonitored}
                  onViewHistory={viewHistory}
                  onBlock={blockContact}
                  onUnblock={unblockContact}
                  initialLoadComplete={initialLoadComplete}
                  scrollerRef={listPaneRef}
                  stickyRef={stickyRef}
                  isDesktop={isDesktop}
                  columns={isWide}
                  searchSlot={searchSlot}
                />
              </div>
              {openPanel === 'settings' && <SettingsPanel isDesktop={isDesktop} ghosted={ghosted} />}
              {openPanel === 'policy' && <PolicyEditor isDesktop={isDesktop} ghosted={ghosted} draft={policyDraft} onDraftChange={setPolicyDraft} contactName={contactName} />}
              {openPanel === 'activity' && <ActivityPanel key={activitySeq} isDesktop={isDesktop} ghosted={ghosted} initialContactId={activityContactId} contacts={contacts} stats={stats} statsError={statsError} onRefreshStats={refreshStats} />}
            </div>
            <div aria-hidden="true" className="h-(--keyboard-height) flex-none lg:hidden" />
          </motion.section>
        </div>

        {/* Both before the detail pane in the DOM, so an open contact covers them. */}
        <BottomEdgeFade className="fixed" />
        {!isDesktop && (
          <div inert={panelOpen} className="pointer-events-none fixed inset-x-0 bottom-(--floating-bottom) flex justify-center *:pointer-events-auto">
            <PanelToolbar placement="floating" openPanel={openPanel} onSelect={(panel) => (panel ? showPanel(panel) : closePanel())} />
          </div>
        )}

        {/* On phones it rides above the tab bar. An open contact shows its own, because glass can only picture the layer it is on. Both wait for the pane to stop, or the glass would keep a picture of the page in motion. */}
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(calc(var(--floating-bottom)+4.5rem),calc(var(--keyboard-height)+0.5rem))] flex justify-center px-4 lg:bottom-6">{saveToast(!panelOpen && !paneBesidePage)}</div>

        <motion.section
          initial={false}
          animate={detailPaneTarget(isDesktop, panelOpen, viewportWidth)}
          transition={{ x: paneTransition, width: paneTransition, opacity: fadeTransition }}
          onAnimationComplete={() => {
            if (!isDesktop) return;
            if (panelOpen) setDesktopDetailReady(true);
            else setPaneBesidePage(false);
          }}
          style={{ ...(titleBar && { paddingTop: titleBar.height }), ...(titleBarSwitching && { transition: TITLE_BAR_OFFSET_MORPH }) }}
          data-glass-skip=""
          aria-label="Contact details"
          aria-hidden={!detailInteractive}
          inert={!detailInteractive}
          className={cn(
            'fixed top-0 right-0 bottom-0 left-0 h-screen bg-background pt-(--safe-top) pr-(--safe-right) pl-(--safe-left) transition-transform duration-[250ms] ease-in-out',
            panelOpen ? 'translate-x-0' : 'translate-x-full',
            // `lg:translate-x-0` cancels the mobile CSS translate; alongside the `x` motion value the two compose and double the slide.
            'lg:absolute lg:left-auto lg:bottom-auto lg:translate-x-0 lg:overflow-hidden lg:border-l lg:border-transparent lg:transition-colors lg:duration-200 lg:ease-in-out',
            detailInteractive && 'lg:border-border',
          )}
        >
          <ContactDetailPanel
            ref={detailPanelRef}
            key={displayedContact?.id}
            contact={displayedContact}
            contacts={contacts}
            entry={displayedEntry}
            strikeLimits={strikeLimits}
            onClose={() => requestSelectContact(null)}
            onToggleMonitor={setMonitored}
            onRunCommand={runCommand}
            onBlock={blockContact}
            onSetEscalation={setEscalation}
            onSetContext={setContext}
            onSetAbout={setAbout}
            onSetCallNuisanceThreshold={setCallNuisanceThreshold}
            onSetBlockBackoffMax={setBlockBackoffMax}
            onMerge={mergeContact}
            onSeparate={separateNumber}
            onViewHistory={viewHistory}
            contactName={contactName}
          />
          <BottomEdgeFade className="absolute" />
          {/* The pane is as tall as the screen without the browser's own bars, which can cover its end. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(100vh-100dvh+max(var(--floating-bottom),var(--keyboard-height)+0.5rem))] z-20 flex justify-center px-4 lg:bottom-6">{saveToast(detailInteractive)}</div>
        </motion.section>

        <SaveStatus state={saveFeedbackState} updateAvailable={updateAvailable} />

        <UnsavedChangesDialog
          open={pendingSelection !== undefined}
          contactName={selectedContact?.name ?? 'this contact'}
          saving={confirmSaving}
          onStay={() => {
            pendingUrlTarget.current = null;
            setPendingSelection(undefined);
          }}
          onDiscard={confirmDiscardAndContinue}
          onSave={confirmSaveAndContinue}
        />
      </div>
    </TooltipProvider>
  );
}

export default App;
