let pending: string | null = null

/** Passes the chosen meal section from the diary to the add-food screen. */
export function setPendingMeal(meal: string): void {
  pending = meal
}

export function takePendingMeal(fallback: string): string {
  const value = pending ?? fallback
  pending = null
  return value
}
