export type Route =
  | { name: 'intro' }
  | { name: 'welcome' }
  | { name: 'home' }
  | { name: 'workouts' }
  | { name: 'history' }
  | { name: 'profile' }
  | { name: 'detail'; programId: string }
  | { name: 'session'; programId: string }
  | { name: 'builder'; programId?: string } // programId set means edit that custom workout
  | { name: 'account'; setup?: boolean }
  | { name: 'plan' }
  | { name: 'auth' }
  | { name: 'leaderboard' }
  | { name: 'admin' }
  | { name: 'discover' }
  | { name: 'equipment'; setup?: boolean }
  | { name: 'calendar'; date?: string };

export type Nav = {
  /** push a screen on top of the current one */
  go: (r: Route) => void;
  /** pop the current screen */
  back: () => void;
  /** switch to a root tab (clears the stack) */
  tab: (r: Route) => void;
  /** screens can intercept the Android back button (return true if handled) */
  setGuard: (fn: (() => boolean) | null) => void;
};
