package com.freshcart.app;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.GeolocationPermissions;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private GeolocationPermissions.Callback geo;
    private String geoOrigin;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.setFitsSystemWindows(true);
        web.addJavascriptInterface(new Bridge(), "NativeApp");
        // Only our own pages load inside the app, so no other site can reach the bridge.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!req.isForMainFrame()) return false;
                if ("https".equals(u.getScheme()) && Uri.parse(BuildConfig.START_URL).getHost().equals(u.getHost())
                        && u.getPath() != null && u.getPath().startsWith("/freshcart/")) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, u));
                return true;
            }
        });
        // Lets the admin choose a product photo.
        web.setWebChromeClient(new WebChromeClient() {
            // Location is given only to our own site, after the phone's permission prompt.
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!Uri.parse(BuildConfig.START_URL).getHost().equals(Uri.parse(origin).getHost())) {
                    callback.invoke(origin, false, false);
                } else if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    geo = callback;
                    geoOrigin = origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 2);
                }
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = callback;
                startActivityForResult(params.createIntent(), 1);
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(BuildConfig.START_URL);
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 3);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request != 2 || geo == null) return;
        boolean allowed = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        geo.invoke(geoOrigin, allowed, false);
        geo = null;
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != 1 || picker == null) return;
        picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picker = null;
    }

    private void toast(String text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    private class Bridge {
        @JavascriptInterface
        public void notify(String title, String text) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel("orders", "Orders", NotificationManager.IMPORTANCE_HIGH));
            nm.notify((int) System.currentTimeMillis(), new Notification.Builder(MainActivity.this, "orders")
                    .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text).setAutoCancel(true).build());
        }

        // Google blocks popup sign-in inside app web views, so the app signs in natively.
        @JavascriptInterface
        public void signIn(String webClientId) {
            runOnUiThread(() -> {
                GetCredentialRequest req = new GetCredentialRequest.Builder()
                        .addCredentialOption(new GetSignInWithGoogleOption.Builder(webClientId).build()).build();
                CredentialManager.create(MainActivity.this).getCredentialAsync(MainActivity.this, req, new CancellationSignal(),
                        getMainExecutor(), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                            @Override
                            public void onResult(GetCredentialResponse res) {
                                try {
                                    Credential c = res.getCredential();
                                    if (!(c instanceof CustomCredential)) { toast("Sign-in failed."); return; }
                                    String token = GoogleIdTokenCredential.createFrom(((CustomCredential) c).getData()).getIdToken();
                                    web.evaluateJavascript("window.nativeGoogleToken(" + JSONObject.quote(token) + ")", null);
                                } catch (Exception e) {
                                    toast("Sign-in failed: " + e.getMessage());
                                }
                            }

                            @Override
                            public void onError(GetCredentialException e) {
                                toast("Sign-in failed: " + e.getMessage());
                            }
                        });
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
