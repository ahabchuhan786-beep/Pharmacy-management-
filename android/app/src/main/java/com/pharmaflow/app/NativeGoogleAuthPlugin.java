package com.pharmaflow.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.tasks.Task;
import java.security.MessageDigest;

@SuppressWarnings("deprecation")
@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private String resolveWebClientId(PluginCall call) {
        String webClientId = call != null ? call.getString("webClientId") : null;
        if (webClientId != null && !webClientId.trim().isEmpty()) {
            return webClientId.trim();
        }
        int resId = getContext()
            .getResources()
            .getIdentifier("default_web_client_id", "string", getContext().getPackageName());
        if (resId != 0) {
            return getContext().getString(resId);
        }
        return "";
    }

    private String getSigningFingerprint(String algorithm) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            Signature[] signatures = null;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signingInfo = info != null ? info.signingInfo : null;
                if (signingInfo != null) {
                    signatures = signingInfo.hasMultipleSigners()
                        ? signingInfo.getApkContentsSigners()
                        : signingInfo.getSigningCertificateHistory();
                }
            } else {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                signatures = info != null ? info.signatures : null;
            }

            if (signatures != null && signatures.length > 0) {
                MessageDigest md = MessageDigest.getInstance(algorithm);
                byte[] digest = md.digest(signatures[0].toByteArray());
                StringBuilder hex = new StringBuilder();
                for (int i = 0; i < digest.length; i++) {
                    if (i > 0) {
                        hex.append(':');
                    }
                    hex.append(String.format("%02X", digest[i] & 0xFF));
                }
                return hex.toString();
            }
        } catch (Exception ignored) {
            // Fall through to empty string
        }
        return "";
    }

    @PluginMethod
    public void getAppSignature(PluginCall call) {
        JSObject result = new JSObject();
        result.put("packageName", getContext().getPackageName());
        result.put("sha1", getSigningFingerprint("SHA-1"));
        result.put("sha256", getSigningFingerprint("SHA-256"));
        call.resolve(result);
    }

    private GoogleSignInClient buildGoogleSignInClient(String webClientId) {
        GoogleSignInOptions.Builder builder = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestProfile();
        if (webClientId != null && !webClientId.isEmpty()) {
            builder.requestIdToken(webClientId);
        }
        return GoogleSignIn.getClient(getActivity(), builder.build());
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        String webClientId = resolveWebClientId(call);
        if (webClientId.isEmpty()) {
            call.reject(
                "Missing Google OAuth Web Client ID in google-services.json or Firebase config.",
                "MISSING_WEB_CLIENT_ID"
            );
            return;
        }

        GoogleSignInClient client = buildGoogleSignInClient(webClientId);
        // Clear cached Google selection so the native account picker always opens cleanly
        client
            .signOut()
            .addOnCompleteListener(
                getActivity(),
                task -> {
                    Intent signInIntent = client.getSignInIntent();
                    startActivityForResult(call, signInIntent, "handleGoogleSignInResult");
                }
            );
    }

    @ActivityCallback
    private void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        Intent data = result != null ? result.getData() : null;
        if (data == null && result != null && result.getResultCode() == Activity.RESULT_CANCELED) {
            call.reject("Google Sign-In was cancelled.", "SIGN_IN_CANCELLED");
            return;
        }

        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String idToken = account != null ? account.getIdToken() : null;
            if (idToken == null || idToken.isEmpty()) {
                String pkg = getContext().getPackageName();
                String sha1 = getSigningFingerprint("SHA-1");
                JSObject errData = new JSObject();
                errData.put("packageName", pkg);
                errData.put("sha1", sha1);
                String msg = "Google Sign-In did not return an ID token. Add SHA-1 "
                    + (sha1.isEmpty() ? "(check release log)" : sha1)
                    + " to Firebase Console > Android App (" + pkg + ").";
                call.reject(msg, "MISSING_ID_TOKEN", errData);
                return;
            }

            JSObject response = new JSObject();
            response.put("idToken", idToken);
            response.put("email", account.getEmail() != null ? account.getEmail() : "");
            response.put("displayName", account.getDisplayName() != null ? account.getDisplayName() : "");
            response.put("photoUrl", account.getPhotoUrl() != null ? account.getPhotoUrl().toString() : "");
            call.resolve(response);
        } catch (ApiException e) {
            int code = e.getStatusCode();
            if (code == GoogleSignInStatusCodes.SIGN_IN_CANCELLED || code == CommonStatusCodes.CANCELED) {
                call.reject("Google Sign-In was cancelled.", "SIGN_IN_CANCELLED", e);
            } else if (code == CommonStatusCodes.DEVELOPER_ERROR) {
                String pkg = getContext().getPackageName();
                String sha1 = getSigningFingerprint("SHA-1");
                String sha256 = getSigningFingerprint("SHA-256");
                JSObject errData = new JSObject();
                errData.put("packageName", pkg);
                errData.put("sha1", sha1);
                errData.put("sha256", sha256);
                String msg = "Google Sign-In requires this APK's SHA-1 fingerprint in Firebase Console > Project Settings > Android App ("
                    + pkg
                    + ")."
                    + (sha1.isEmpty() ? "" : " SHA-1: " + sha1);
                call.reject(msg, "DEVELOPER_ERROR", e, errData);
            } else if (code == CommonStatusCodes.NETWORK_ERROR) {
                call.reject("Network error during Google Sign-In. Please check your internet connection.", "NETWORK_ERROR", e);
            } else if (code == GoogleSignInStatusCodes.SIGN_IN_FAILED) {
                call.reject(
                    "Google Sign-In failed (code " + code + "). Ensure Google Play Services is updated and SHA-1 is configured in Firebase Console.",
                    "SIGN_IN_FAILED",
                    e
                );
            } else {
                call.reject("Google Sign-In failed (code " + code + "): " + e.getMessage(), "STATUS_" + code, e);
            }
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        String webClientId = resolveWebClientId(call);
        GoogleSignInClient client = buildGoogleSignInClient(webClientId);
        client
            .signOut()
            .addOnCompleteListener(
                getActivity(),
                task -> call.resolve()
            );
    }
}
