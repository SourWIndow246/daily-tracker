/** The ring fill and count-up play the first time the Steps card shows in a session; after that it is just drawn. */
let shown = false

export const introPending = (): boolean => !shown
export const markIntroShown = (): void => {
  shown = true
}
/** Test hook: forget that the card has been shown. */
export const resetStepsCardIntro = (): void => {
  shown = false
}
