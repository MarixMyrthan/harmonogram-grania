"""Install the native Android widget into a generated Capacitor project."""
import json
from pathlib import Path
import re

config = json.loads(Path("capacitor.config.json").read_text())
package = config["appId"]
if not re.fullmatch(r"[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+", package):
    raise SystemExit("Unexpected Android package name")
main = Path("android/app/src/main")
java = main / "java" / Path(*package.split("."))
res = main / "res"

def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")

write(java / "ScheduleWidget.java", """package PACKAGE;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class ScheduleWidget extends AppWidgetProvider {
    static final String PREFS = "schedule_widget";
    static final String DATE = "pinned_day";

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, ScheduleWidget.class));
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        String day = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DATE, "");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.schedule_widget);
        views.setTextViewText(R.id.widget_date, day == null || day.isEmpty() ? "Nie wybrano terminu" : day);
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent click = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        views.setOnClickPendingIntent(R.id.widget_root, click);
        if (ids.length > 0) manager.updateAppWidget(ids, views);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }
}
""".replace("PACKAGE", package))

write(java / "ScheduleWidgetPlugin.java", """package PACKAGE;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

@CapacitorPlugin(name = "ScheduleWidget")
public class ScheduleWidgetPlugin extends Plugin {
    @PluginMethod public void setDate(PluginCall call) {
        String day = call.getString("day");
        try {
            if (day == null || !day.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) {
                call.reject("Invalid date"); return;
            }
            LocalDate date = LocalDate.parse(day);
            String display = date.format(DateTimeFormatter.ofPattern("dd.MM.yyyy", Locale.ROOT));
            getContext().getSharedPreferences(ScheduleWidget.PREFS, Context.MODE_PRIVATE)
                .edit().putString(ScheduleWidget.DATE, display).apply();
            ScheduleWidget.refresh(getContext());
            call.resolve();
        } catch (Exception ex) { call.reject("Cannot set widget date"); }
    }

    @PluginMethod public void clear(PluginCall call) {
        getContext().getSharedPreferences(ScheduleWidget.PREFS, Context.MODE_PRIVATE)
            .edit().remove(ScheduleWidget.DATE).apply();
        ScheduleWidget.refresh(getContext());
        call.resolve();
    }

    @PluginMethod public void pin(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean requested = false;
            try {
                AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported()) {
                    requested = manager.requestPinAppWidget(
                        new ComponentName(getContext(), ScheduleWidget.class), null, null);
                }
                JSObject result = new JSObject();
                result.put("requested", requested);
                call.resolve(result);
            } catch (Exception ex) { call.reject("Cannot request widget"); }
        });
    }
}
""".replace("PACKAGE", package))

write(res / "layout/schedule_widget.xml", """<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root" android:layout_width="match_parent"
    android:layout_height="match_parent" android:orientation="vertical"
    android:gravity="center_vertical" android:padding="14dp"
    android:background="@drawable/schedule_widget_background">
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content"
        android:text="@string/app_name" android:textColor="#FFFFFF"
        android:textSize="14sp" android:textStyle="bold" android:maxLines="2" />
    <TextView android:id="@+id/widget_date" android:layout_width="match_parent"
        android:layout_height="wrap_content" android:text="Nie wybrano terminu"
        android:textColor="#FFFFFF" android:textSize="23sp" android:textStyle="bold"
        android:layout_marginTop="6dp" android:maxLines="2" />
    <TextView android:layout_width="match_parent" android:layout_height="wrap_content"
        android:text="Ręcznie wybrana data • Otwórz" android:textColor="#E0E7FF"
        android:textSize="12sp" android:layout_marginTop="5dp" />
</LinearLayout>
""")
color = "#4C1D95" if package.endswith("grania") else "#1D4ED8"
write(res / "drawable/schedule_widget_background.xml", """<shape xmlns:android="http://schemas.android.com/apk/res/android">
    <solid android:color="COLOR" />
    <corners android:radius="20dp" />
</shape>
""".replace("COLOR", color))
write(res / "xml/schedule_widget_info.xml", """<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="180dp" android:minHeight="100dp"
    android:initialLayout="@layout/schedule_widget"
    android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen"
    android:updatePeriodMillis="0" />
""")

activity = java / "MainActivity.java"
text = activity.read_text(encoding="utf-8")
if "registerPlugin(ScheduleWidgetPlugin.class)" not in text:
    # Generated Capacitor activity is intentionally empty; fail rather than
    # overwrite an unexpected custom activity.
    text, count = re.subn(r"(public class MainActivity extends BridgeActivity\s*\{)\s*\}", lambda m: m[1]+"""
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(ScheduleWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
""", text)
    if count != 1:
        raise SystemExit("Unexpected MainActivity template")
    write(activity, text)

manifest = main / "AndroidManifest.xml"
text = manifest.read_text(encoding="utf-8")
if ".ScheduleWidget" not in text:
    if text.count("</application>") != 1:
        raise SystemExit("Unexpected Android manifest")
    text = text.replace("</application>", """    <receiver android:name=".ScheduleWidget" android:exported="false">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/schedule_widget_info" />
        </receiver>
    </application>""")
    write(manifest, text)
print("Android home-screen widget installed")
