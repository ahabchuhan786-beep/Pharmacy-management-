package com.pharmaflow.app;

import android.app.Activity;
import android.content.Intent;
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
                call.reject(
                    "Google Sign-In succeeded but did not return an ID token. Check OAuth Web Client ID and Android SHA-1 in Firebase Console.",
                    "MISSING_ID_TOKEN"
                );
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
                call.reject(
                    "Google Sign-In requires this APK's SHA-1 fingerprint registered in Firebase Console > Project Settings > Android App (Com.pharmaflow.app).",
                    "DEVELOPER_ERROR",
                    e
                );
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
