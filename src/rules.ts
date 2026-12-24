// Which driving rules a race runs by. 1 is every release up to 1.6; 2 is the
// prototype in contact.ts and slip-angle.ts. Lap records, ghosts and a network
// game only compare runs of the same number.
// corner is how hard the assisted plan takes a bend when nobody steers: 1 is
// 8.8 m/s² across, which a CX-30 on gravel does three times over.
// contact is which of the two decides what happens when cars touch. The second
// has been the game's since 1.7: network games from before cannot join (version 9).
export const rules:{version:1 | 2, corner:number, contact:1 | 2} = {version:1, corner:1, contact:2}
