export type Credit = number;
export const charge = (credit: Credit) => credit + 1;
export const normalize = (credit: Credit) => Math.max(0, credit);
