package com.dailytracker.app.widget;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.HashSet;
import java.util.Set;

/**
 * Local Capacitor plugin that links the page to the home-screen widget (src/app/widgetSync.ts).
 *
 *   setSnapshot({ json, ack? })  store today's snapshot, drop the queued taps whose ids are in ack,
 *                                redraw the widget
 *   getPendingActions()          { actions: [...] } the taps made on the widget and not yet acked
 *   event "widgetAction"         a tap was queued while the app is running: go and fetch them
 *
 * getPendingActions does not clear the queue. The page applies the taps and then acks them in its
 * next setSnapshot, so a crash between the two cannot lose a tap; the page remembers which ids it
 * has applied, so a repeat delivery is harmless.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    private static WidgetBridgePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    /** Called by the receiver after it queues a tap; tells the page if there is one. */
    static void notifyActionQueued() {
        WidgetBridgePlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("widgetAction", new JSObject());
    }

    @PluginMethod
    public void setSnapshot(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json is required");
            return;
        }
        Set<String> acked = new HashSet<>();
        JSArray ids = call.getArray("ack");
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                String id = ids.optString(i);
                if (!id.isEmpty()) acked.add(id);
            }
        }
        try {
            WidgetStore.setSnapshot(getContext(), json, acked);
        } catch (JSONException e) {
            call.reject("The snapshot is not valid JSON", e);
            return;
        }
        WidgetRenderer.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getPendingActions(PluginCall call) {
        JSObject result = new JSObject();
        result.put("actions", WidgetStore.readActions(getContext()));
        call.resolve(result);
    }
}
