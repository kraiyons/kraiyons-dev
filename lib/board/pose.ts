const RAD = Math.PI / 180;

/** How far a mark stands up from the board, in radians. */
export const leanOf = (lean: number, pitch: number): number => -lean * pitch * RAD;
/** The extra height that keeps a leaning mark's lower edge off the board. */
export const liftOf = (size: number, lean: number): number => size * 0.45 * Math.sin(Math.abs(lean));
