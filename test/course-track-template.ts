// The per-track test of a track lane (decision 7.5 in
// .studio/t3/tracks/decision.md). Copy this file to
// test/course-<id>.test.ts and set the id. G3 holds lap one to the
// long-layout table (decision 1.1); a lane that changes its polygon passes
// the band its probe recorded as lapOne. Leave allowPending on while the
// lane's pieces wait for their kinds (step a); turn it off for step b.
//
// The switch races the v5 card in this test's own process. It must be set
// before the game loads, so the game is imported after it.
process.env.SANDUR_COURSES = '5'
const { courseSuite } = await import('./course-harness')

courseSuite('brekka', { allowPending: true })

export {}
