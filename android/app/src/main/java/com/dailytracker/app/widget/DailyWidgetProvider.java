package com.dailytracker.app.widget;

import android.content.Context;

/**
 * The configurable "Daily" widget: each placed instance shows the sections its owner picked in
 * DailyConfigActivity. The choice is kept per widget id, so it is dropped when the widget is removed.
 */
public class DailyWidgetProvider extends BaseWidgetProvider {
    @Override
    int kind() {
        return WidgetRenderer.KIND_DAILY;
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        for (int id : appWidgetIds) WidgetConfig.remove(context, id);
    }
}
