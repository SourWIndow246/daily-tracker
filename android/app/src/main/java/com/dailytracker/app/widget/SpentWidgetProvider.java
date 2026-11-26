package com.dailytracker.app.widget;

/** The "Daily: Spent today" widget: today's spending in rupees. Tapping it opens Money. */
public class SpentWidgetProvider extends BaseWidgetProvider {
    @Override
    int kind() {
        return WidgetRenderer.KIND_SPENT;
    }
}
