package com.dailytracker.app.widget;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import com.dailytracker.app.R;

import java.util.ArrayList;
import java.util.List;

/**
 * Choose what a "Daily" widget shows: tick the sections you want and move them up or down to set
 * their order. Opened by the launcher when the widget is placed and, on Android 12 and later, when the
 * person reconfigures it. Back (or leaving) places nothing and changes nothing.
 */
public class DailyConfigActivity extends AppCompatActivity {
    private int appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    /** Every section, in the order shown: the chosen ones first, in their order, then the rest. */
    private final List<String> order = new ArrayList<>();
    private final List<String> chosen = new ArrayList<>();
    private LinearLayout list;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Bundle extras = getIntent() == null ? null : getIntent().getExtras();
        if (extras != null) {
            appWidgetId =
                extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        }
        // Until Save, the answer is "cancelled": the launcher then does not place the widget.
        setResult(RESULT_CANCELED, resultIntent());
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }

        chosen.addAll(WidgetConfig.load(this, appWidgetId));
        order.addAll(chosen);
        for (String key : WidgetConfig.ALL) if (!order.contains(key)) order.add(key);

        setContentView(R.layout.activity_widget_config);
        list = findViewById(R.id.config_list);
        findViewById(R.id.config_save).setOnClickListener(v -> save());
        renderRows();
    }

    private Intent resultIntent() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
    }

    private void renderRows() {
        list.removeAllViews();
        for (int i = 0; i < order.size(); i++) {
            final String key = order.get(i);
            View row = getLayoutInflater().inflate(R.layout.config_row, list, false);

            CheckBox check = row.findViewById(R.id.config_check);
            check.setText(labelFor(key));
            check.setChecked(chosen.contains(key));
            check.setOnCheckedChangeListener(
                (button, isChecked) -> {
                    if (isChecked) {
                        if (!chosen.contains(key)) chosen.add(key);
                    } else {
                        chosen.remove(key);
                    }
                });

            TextView up = row.findViewById(R.id.config_up);
            up.setContentDescription(getString(R.string.widget_config_move_up, labelFor(key)));
            up.setEnabled(i > 0);
            up.setAlpha(i > 0 ? 1f : 0.3f);
            final int index = i;
            up.setOnClickListener(v -> move(index, -1));

            TextView down = row.findViewById(R.id.config_down);
            down.setContentDescription(getString(R.string.widget_config_move_down, labelFor(key)));
            down.setEnabled(i < order.size() - 1);
            down.setAlpha(i < order.size() - 1 ? 1f : 0.3f);
            down.setOnClickListener(v -> move(index, 1));

            list.addView(row);
        }
    }

    private void move(int index, int by) {
        int to = index + by;
        if (to < 0 || to >= order.size()) return;
        String key = order.remove(index);
        order.add(to, key);
        renderRows();
    }

    private String labelFor(String key) {
        switch (key) {
            case WidgetConfig.HABITS:
                return getString(R.string.widget_config_habits);
            case WidgetConfig.WATER:
                return getString(R.string.widget_config_water);
            case WidgetConfig.SPENT:
                return getString(R.string.widget_config_spent);
            case WidgetConfig.MEDS:
                return getString(R.string.widget_config_meds);
            case WidgetConfig.STEPS:
                return getString(R.string.widget_config_steps);
            case WidgetConfig.FOCUS:
                return getString(R.string.widget_config_focus);
            default:
                return key;
        }
    }

    private void save() {
        // The order on screen is the order on the widget; only the ticked sections are kept.
        List<String> keys = new ArrayList<>();
        for (String key : order) if (chosen.contains(key)) keys.add(key);
        if (keys.isEmpty()) {
            Toast.makeText(this, R.string.widget_config_none, Toast.LENGTH_SHORT).show();
            return;
        }
        WidgetConfig.save(this, appWidgetId, keys);
        // Draw it now, so the widget is right the moment this screen closes.
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        WidgetRenderer.update(this, manager, appWidgetId, WidgetRenderer.KIND_DAILY);
        setResult(RESULT_OK, resultIntent());
        finish();
    }
}
