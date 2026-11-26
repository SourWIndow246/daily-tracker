package com.dailytracker.app.widget;

/** The "Daily: Water" widget: glasses so far, the goal and a big +1. */
public class WaterWidgetProvider extends BaseWidgetProvider {
    @Override
    int kind() {
        return WidgetRenderer.KIND_WATER;
    }
}
