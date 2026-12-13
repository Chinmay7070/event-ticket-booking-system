/** plural(1, 'ticket') is "1 ticket", plural(2, 'ticket') is "2 tickets". */
export const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
