package dev.linkloom.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LinkLoomShare")
public class LinkLoomSharePlugin extends Plugin {

    private JSObject pendingShare = null;

    @Override
    public void load() {
        super.load();
        if (getActivity() != null) {
            extractShareFromIntent(getActivity().getIntent(), false);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        extractShareFromIntent(intent, true);
    }

    private void extractShareFromIntent(Intent intent, boolean emitEvent) {
        if (intent == null) {
            return;
        }
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null || !type.startsWith("text/")) {
            return;
        }

        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String sharedTitle = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if (sharedTitle == null || sharedTitle.trim().isEmpty()) {
            sharedTitle = intent.getStringExtra(Intent.EXTRA_TITLE);
        }

        if ((sharedText == null || sharedText.trim().isEmpty()) && (sharedTitle == null || sharedTitle.trim().isEmpty())) {
            return;
        }

        JSObject payload = new JSObject();
        payload.put("text", sharedText != null ? sharedText : "");
        payload.put("title", sharedTitle != null ? sharedTitle : "");

        // Consume intent extras so configuration changes do not replay the share
        intent.setAction("");
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_SUBJECT);
        intent.removeExtra(Intent.EXTRA_TITLE);

        pendingShare = payload;

        if (emitEvent) {
            notifyListeners("shareReceived", payload);
        }
    }

    @PluginMethod
    public void consumePendingShare(PluginCall call) {
        JSObject result = new JSObject();
        if (pendingShare != null) {
            result.put("hasShare", true);
            result.put("text", pendingShare.getString("text", ""));
            result.put("title", pendingShare.getString("title", ""));
            pendingShare = null;
        } else {
            result.put("hasShare", false);
        }
        call.resolve(result);
    }
}
