package com.dailytracker.app.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * The "Daily: Today" home-screen widget. The system calls this for placing, resizing and periodic
 * updates (onUpdate), and for the clock changes registered in the manifest. Taps inside the widget go
 * to WidgetActionReceiver instead, which is not exported.
 */
public class TodayWidgetProvider extends AppWidgetProvider {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WidgetRenderer.updateAll(context); // the clock was set, so the day may have changed
            return;
        }
        super.onReceive(context, intent); // APPWIDGET_UPDATE, OPTIONS_CHANGED, DELETED, ...
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) WidgetRenderer.update(context, manager, id);
        WidgetRenderer.scheduleMidnightRefresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(
            Context context, AppWidgetManager manager, int appWidgetId, Bundle newOptions) {
        // Resized: the number of rows that fit changes.
        WidgetRenderer.update(context, manager, appWidgetId);
    }

    @Override
    public void onDisabled(Context context) {
        WidgetRenderer.cancelMidnightRefresh(context); // the last widget was removed
    }
}
