package com.dailytracker.app.widget;

/**
 * Decides which parts of a multi-section widget fit into a height, with no Android classes so it
 * is easy to reason about. Sections are tried in the order the person chose. A section that fits
 * whole is shown whole. A list section that does not is cut after the last whole row that fits and
 * followed by a "+N more" row. Anything that cannot be shown at all is left out, and one "More"
 * row at the end says so. Rows are never cut: every height here is a whole row.
 */
final class WidgetPlanner {
    /** Height of the "+N more" and "More" rows (widget_row_note at its minimum). */
    static final int MORE = 28;

    /** A section that is left out entirely. */
    static final int LEFT_OUT = -1;

    private WidgetPlanner() {}

    /**
     * @param heading  per section: height of its heading, 0 if it has none
     * @param items    per section: height of each row, in order
     * @param flexible per section: true if it may be cut short with a "+N more" row
     * @param budgetDp the height available for all of it
     * @return per section: how many rows to show (all of them when it fits whole), or LEFT_OUT.
     *     If any section is LEFT_OUT, room for the "More" row has been kept free (see needsFooter).
     */
    static int[] plan(int[] heading, int[][] items, boolean[] flexible, int budgetDp) {
        int[] shown = run(heading, items, flexible, budgetDp);
        if (!anyLeftOut(shown)) return shown;
        return run(heading, items, flexible, budgetDp - MORE);
    }

    /** True when the "More" row should follow the sections: something was left out and it fits. */
    static boolean needsFooter(int[] shown, int budgetDp) {
        return anyLeftOut(shown) && budgetDp >= MORE;
    }

    private static boolean anyLeftOut(int[] shown) {
        for (int n : shown) if (n == LEFT_OUT) return true;
        return false;
    }

    private static int[] run(int[] heading, int[][] items, boolean[] flexible, int budgetDp) {
        int[] shown = new int[items.length];
        int used = 0;
        for (int i = 0; i < items.length; i++) {
            int total = heading[i];
            for (int h : items[i]) total += h;
            if (used + total <= budgetDp) {
                shown[i] = items[i].length;
                used += total;
                continue;
            }
            shown[i] = LEFT_OUT;
            if (!flexible[i]) continue;
            int room = budgetDp - used - heading[i] - MORE;
            int count = 0;
            int height = 0;
            for (int h : items[i]) {
                if (height + h > room) break;
                height += h;
                count++;
            }
            if (count > 0) {
                shown[i] = count;
                used += heading[i] + height + MORE;
            }
        }
        return shown;
    }
}
