package dev.linkloom.app;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "LinkLoomFiles")
public class LinkLoomFilesPlugin extends Plugin {

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private byte[] pendingBytes = null;
    private String pendingFileName = null;

    @PluginMethod
    public void saveFile(PluginCall call) {
        String content = call.getString("content");
        String fileName = call.getString("filename", "export.txt");
        String mimeType = call.getString("mimeType", "application/octet-stream");

        if (content == null) {
            call.reject("Missing file content");
            return;
        }

        int semi = mimeType.indexOf(';');
        if (semi > 0) {
            mimeType = mimeType.substring(0, semi).trim();
        }
        if (mimeType.isEmpty()) {
            mimeType = "application/octet-stream";
        }

        pendingBytes = content.getBytes(StandardCharsets.UTF_8);
        pendingFileName = fileName;

        // Drop large payload from saved PluginCall before launching system file picker
        call.getData().remove("content");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, fileName);

        startActivityForResult(call, intent, "onSaveFileResult");
    }

    @ActivityCallback
    private void onSaveFileResult(PluginCall call, ActivityResult result) {
        byte[] bytesToWrite = pendingBytes;
        String fallbackName = pendingFileName;
        pendingBytes = null;
        pendingFileName = null;

        if (call == null) {
            return;
        }

        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            JSObject res = new JSObject();
            res.put("saved", false);
            res.put("canceled", true);
            call.resolve(res);
            return;
        }

        if (bytesToWrite == null) {
            call.reject("Export data expired before saving");
            return;
        }

        Uri uri = result.getData().getData();
        ioExecutor.execute(() -> {
            try (
                OutputStream out = getContext().getContentResolver().openOutputStream(uri, "w");
                ByteArrayInputStream in = new ByteArrayInputStream(bytesToWrite)
            ) {
                if (out == null) {
                    call.reject("Could not open output destination");
                    return;
                }
                byte[] buffer = new byte[65536];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                out.flush();

                String displayName = queryDisplayName(uri);
                JSObject res = new JSObject();
                res.put("saved", true);
                res.put("canceled", false);
                res.put("fileName", displayName != null ? displayName : (fallbackName != null ? fallbackName : ""));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to save file: " + e.getMessage(), e);
            }
        });
    }

    private String queryDisplayName(Uri uri) {
        try (
            Cursor cursor = getContext()
                .getContentResolver()
                .query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)
        ) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    return cursor.getString(idx);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    @Override
    protected void handleOnDestroy() {
        ioExecutor.shutdownNow();
        pendingBytes = null;
        super.handleOnDestroy();
    }
}
