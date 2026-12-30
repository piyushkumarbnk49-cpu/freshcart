package com.freshcart.app;

import android.app.Activity;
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
    private static final String HOST = "piyushkumarbnk49-cpu.github.io";
    private static final String URL = "https://" + HOST + "/freshcart/";
    private static final int PICK_PHOTO = 1;
    private WebView web;
    private ValueCallback<Uri[]> photo;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.setFitsSystemWindows(true);
        web.addJavascriptInterface(new Bridge(), "FreshCartNative");
        // Only our own pages open as the main page, so no other site can reach the bridge.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!req.isForMainFrame() || ("https".equals(u.getScheme()) && HOST.equals(u.getHost()))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { toast("Cannot open this link."); }
                return true;
            }
        });
        // Lets the admin choose a product photo.
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (photo != null) photo.onReceiveValue(null);
                photo = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_PHOTO);
                } catch (Exception e) {
                    photo = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(URL);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_PHOTO || photo == null) return;
        photo.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        photo = null;
    }

    private void toast(String text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    private class Bridge {
        // Google blocks popup sign-in inside app web views, so sign in natively.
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
                                    String token = GoogleIdTokenCredential.createFrom(((CustomCredential) c).getData()).getIdToken();
                                    web.evaluateJavascript("window.nativeGoogleToken(" + JSONObject.quote(token) + ")", null);
                                } catch (Exception e) {
                                    toast("Sign-in failed: " + e);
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
