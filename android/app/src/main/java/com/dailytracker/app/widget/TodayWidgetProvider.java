package com.dailytracker.app.widget;

/**
 * The "Daily: Habits" home-screen widget (still called Today inside: this class name and its manifest
 * entry are what widgets already on a home screen are bound to, so they must not change).
 */
public class TodayWidgetProvider extends BaseWidgetProvider {
    @Override
    int kind() {
        return WidgetRenderer.KIND_HABITS;
    }
}
